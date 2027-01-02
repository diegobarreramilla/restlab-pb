const path = require('path');
const { default: chalk } = require('chalk');
const { compareWithDescription } = require('@routejay/common');
const { proposeContractFix, proposeRequests, requestWithFix } = require('@routejay/converters');
const { createCollectionJsonFromPathname, withPathnameAsUid } = require('../utils/collection');
const { routeText, describeChange, readRoutes } = require('../utils/project-routes');
const { createRequests, saveRequest } = require('../utils/write-requests');
const { pluralizeWord } = require('../utils/common');
const { EXIT_STATUS } = require('../constants');

const command = 'routes <project>';
const desc = 'Create the requests a project\'s routes lack, or add to one request what its route asks for';

const builder = (yargs) => {
  return yargs
    .positional('project', {
      type: 'string',
      description: 'The folder of the project, or an OpenAPI file'
    })
    .option('create', {
      type: 'boolean',
      default: false,
      description: 'Create a request for each route that no request calls'
    })
    .option('server', {
      type: 'string',
      description: 'What the new requests put before the path. By default, what the other requests use'
    })
    .option('complete', {
      type: 'string',
      description: 'The file of one request, to add the parameters, headers and body fields its route requires'
    })
    .option('format', {
      type: 'string',
      choices: ['text', 'json'],
      default: 'text',
      description: 'How to print the result'
    })
    .conflicts('complete', 'server')
    .example('$0 routes ../shop-api', 'List the routes without a request and what the requests lack')
    .example('$0 routes ../shop-api --create', 'Create the requests that are missing')
    .example('$0 routes openapi.yml --complete orders/create.bru', 'Add to one request what the description requires')
    .epilogue('Without --create or --complete nothing is written. Files are never overwritten by --create, and nothing is sent.');
};

const fail = (message, exitCode) => {
  console.error(chalk.red(message));
  process.exit(exitCode);
};

// What a project says is shown as text: it cannot move the cursor or repaint what is on the terminal.
const printable = (text) => String(text).replace(/[\x00-\x1F\x7F-\x9F]/g, '');

const lackOf = (finding) => finding.changes.filter(({ change }) => change === 'missing');

const printRequests = (server, requests) => requests.forEach(({ request, name, folder, location, isPathUnsure }) => {
  const route = routeText({ method: request.method, path: printable(`${server}${request.path}`), location: location && printable(location) });
  console.log(`  ${route}  ${chalk.dim(printable(folder ? `${folder} / ${name}` : name))}${isPathUnsure ? chalk.yellow('  its start could not be found in the code') : ''}`);
});

const listAll = ({ project, server, requests, incomplete, format }) => {
  if (format === 'json') {
    const { source, specFile, truncated, routeCount } = project;
    console.log(JSON.stringify({
      source, specFile, truncated, routeCount, server,
      missing: requests.map(({ name, folder, location, isPathUnsure, request }) => ({ method: request.method, path: request.path, name, folder, location, pathUnsure: isPathUnsure })),
      incomplete
    }, null, 2));
    return;
  }
  if (project.truncated) console.log(chalk.yellow('The folder was too large to read whole, so some routes may be missing.'));
  console.log(chalk.bold(`Routes without a request: ${requests.length}`));
  printRequests(server, requests);
  if (requests.length) console.log(chalk.dim('  Add --create to create them.'));
  console.log(chalk.bold(`\nRequests that lack something their route requires: ${incomplete.length}`));
  incomplete.forEach(({ file, changes }) => {
    console.log(`  ${chalk.yellow(printable(file))}`);
    changes.forEach((change) => console.log(chalk.dim(`    - ${printable(describeChange(change))}`)));
  });
  if (incomplete.length) console.log(chalk.dim('  Add --complete <file> to complete one of them.'));
};

const createAll = ({ collection, server, requests, format }) => {
  // The path is most likely short of its start, so the request would call the wrong address.
  const skipped = requests.filter(({ isPathUnsure }) => isPathUnsure);
  const { created, failed } = createRequests(collection, server, requests.filter(({ isPathUnsure }) => !isPathUnsure));
  if (format === 'json') {
    console.log(JSON.stringify({ server, created, skipped: skipped.map(({ name, request }) => ({ name, method: request.method, path: request.path })), failed }, null, 2));
  } else {
    console.log(created.length ? chalk.green(`Created ${created.length} ${pluralizeWord(created.length, 'request')}, sent to ${printable(server)}`) : 'No request was created');
    created.forEach((file) => console.log(`  ${printable(file)}`));
    if (skipped.length) {
      console.log(chalk.yellow(`\nNot created, as where their router is mounted could not be found: ${skipped.length}`));
      printRequests('', skipped.map((request) => ({ ...request, isPathUnsure: false })));
      console.log(chalk.dim('  Create one of them with its whole path and the rest will follow it.'));
    }
    failed.forEach(({ name, reason }) => console.log(chalk.red(`  ${printable(name)}: ${printable(reason)}`)));
  }
  process.exitCode = failed.length ? EXIT_STATUS.ERROR_GENERIC : 0;
};

const findRequest = (items, pathname) => {
  for (const item of items) {
    const found = item.type === 'folder' ? findRequest(item.items, pathname) : item.pathname === pathname && item;
    if (found) return found;
  }
  return null;
};

const completeOne = ({ collection, project, findings, file, format }) => {
  const pathname = path.resolve(collection.pathname, file);
  const item = findRequest(collection.items, pathname);
  if (!item) return fail(`Not a request of this collection: ${file}`, EXIT_STATUS.ERROR_FILE_NOT_FOUND);

  const finding = findings.find(({ kind, request }) => kind === 'contract' && request.uid === pathname);
  const fix = finding && proposeContractFix(project, finding);
  const { uid, pathname: at, ...saved } = item;
  const completed = fix && { ...saved, request: { ...saved.request, ...requestWithFix(item, fix) } };
  if (completed) saveRequest(pathname, completed, collection.format);

  const added = completed ? lackOf(finding) : [];
  if (format === 'json') {
    console.log(JSON.stringify({ file: path.relative(collection.pathname, pathname), added }, null, 2));
  } else if (completed) {
    console.log(chalk.green(`Completed ${printable(file)}. Review the values it was given:`));
    added.forEach((change) => console.log(`  - ${printable(describeChange(change)).replace(/ is missing$/, '')}`));
  } else {
    console.log('Nothing to add: the request has all its route requires, or no description says what it takes.');
  }
};

// A folder has the name the user gave it, which may not be the one of its directory.
const withFolderNames = (items) => items.map((item) =>
  (item.type === 'folder' ? { ...item, name: item.root?.meta?.name || item.name, items: withFolderNames(item.items) } : item));

const handler = async (argv) => {
  try {
    if (argv.create && argv.complete !== undefined) return fail('Use --create or --complete, not both', EXIT_STATUS.ERROR_GENERIC);
    const collectionPath = process.cwd();
    const { format } = argv;
    const loaded = createCollectionJsonFromPathname(collectionPath);
    const collection = { ...loaded, items: withFolderNames(withPathnameAsUid(loaded.items)) };

    const target = path.resolve(collectionPath, argv.project);
    const { project: read, error, exitCode } = await readRoutes(target);
    if (error) return fail(error, exitCode);
    const project = { ...read, projectPath: target };
    const { findings } = compareWithDescription(project.spec, collection.items, collection.root);

    if (argv.complete !== undefined) return completeOne({ collection, project, findings, file: argv.complete, format });

    const proposal = proposeRequests(project, findings, collection);
    const server = argv.server ?? proposal.server;
    if (/[\r\n]/.test(server)) return fail('--server takes one line', EXIT_STATUS.ERROR_GENERIC);
    if (argv.create) return createAll({ collection, server, requests: proposal.requests, format });

    const incomplete = findings
      .filter((finding) => finding.kind === 'contract' && lackOf(finding).length)
      .map((finding) => ({ file: path.relative(collectionPath, finding.request.uid), route: finding.route, changes: lackOf(finding) }));
    listAll({ project, server, requests: proposal.requests, incomplete, format });
  } catch (error) {
    fail(error.message, EXIT_STATUS.ERROR_GENERIC);
  }
};

module.exports = { command, desc, builder, handler };
