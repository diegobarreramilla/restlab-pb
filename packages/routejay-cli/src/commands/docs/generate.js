const fs = require('fs');
const path = require('path');
const { default: chalk } = require('chalk');
const { routejayToOpenCollection } = require('@routejay/converters');
const { generateApiDocs, getApiDocsFileName, resolveCollectionVersion, utils } = require('@routejay/common');
const viewer = require('@routejay/common/api-docs-viewer');
const { createCollectionJsonFromPathname } = require('../../utils/collection');
const { loadEnvironments } = require('../../utils/environment');
const { parseListOption, pluralizeWord, stripRequestItems } = require('../../utils/common');
const { getGitRemoteUrl } = require('../../utils/git');
const { EXIT_STATUS } = require('../../constants');

const { resolveEnvironmentInheritance } = utils;

// The nearest folder above with a workspace.yml, whose environments are the global ones
const findWorkspace = (directory) => {
  if (fs.existsSync(path.join(directory, 'workspace.yml'))) return directory;
  const parent = path.dirname(directory);
  return parent === directory ? null : findWorkspace(parent);
};

const loadGlobalVariables = async (collectionPath, name) => {
  const workspace = findWorkspace(collectionPath);
  if (!workspace) {
    console.error(chalk.red('--global-env needs the collection to be inside a workspace folder.'));
    process.exit(EXIT_STATUS.ERROR_GLOBAL_ENV_REQUIRES_WORKSPACE);
  }
  const environments = await loadEnvironments(workspace, 'yml');
  const environment = environments.find((candidate) => candidate.name === name);
  if (!environment) {
    console.error(chalk.red('Global environment not found: ') + chalk.dim(name));
    process.exit(EXIT_STATUS.ERROR_GLOBAL_ENV_NOT_FOUND);
  }
  return resolveEnvironmentInheritance({ environments, targetEnvironment: environment, merge: true }).variables;
};

const command = 'generate';
const desc = 'Generate the documentation of the collection as one HTML file, or as Markdown';

const builder = (yargs) => {
  return yargs
    .option('output', {
      alias: 'o',
      type: 'string',
      description: 'Path to write the documentation file (defaults to the collection name)'
    })
    .option('envs', {
      type: 'array',
      description: 'Environments to include (comma-separated)'
    })
    .option('exclude-envs', {
      type: 'array',
      description: 'Environments to leave out of --all-envs or --envs (comma-separated)'
    })
    .option('all-envs', {
      type: 'boolean',
      default: false,
      description: 'Include every environment in the collection'
    })
    .option('tags', {
      type: 'array',
      description: 'Only include requests with these tags (comma-separated)'
    })
    .option('exclude-tags', {
      type: 'array',
      description: 'Skip requests with these tags (comma-separated)'
    })
    .option('git-link', {
      type: 'boolean',
      description: 'Add a link to the git repo (on by default; --no-git-link to skip)'
    })
    .option('folder', {
      type: 'string',
      description: 'Document only this folder, by its names from the collection down (e.g. Users/Admin)'
    })
    .option('format', {
      choices: ['html', 'markdown'],
      default: 'html',
      description: 'A web page, or Markdown for a repository or an AI agent'
    })
    .option('global-env', {
      type: 'string',
      description: 'Add the variables of this environment of the workspace'
    })
    .option('scripts', {
      type: 'boolean',
      default: false,
      description: 'Include scripts and tests'
    })
    .option('try-it', {
      type: 'boolean',
      default: true,
      description: 'Let readers send requests from the page (--no-try-it for a page that connects to nothing)'
    })
    .example('$0 docs generate --folder Users/Admin', 'Document only one folder')
    .example('$0 docs generate --format markdown -o API.md', 'Write Markdown')
    .example('$0 docs generate', 'Document the collection in the current folder')
    .example('$0 docs generate -o docs/api.html', 'Save the page to a specific path')
    .example('$0 docs generate --envs Production', 'Include just the Production environment')
    .example('$0 docs generate --envs staging,prod', 'Include several environments (comma-separated)')
    .example('$0 docs generate --all-envs', 'Include every environment')
    .example('$0 docs generate --all-envs --exclude-envs Local', 'Include every environment except Local')
    .example('$0 docs generate --envs staging,prod --exclude-envs prod', 'Include staging and prod, then drop prod')
    .example('$0 docs generate --tags public,stable', 'Only document requests tagged public or stable')
    .example('$0 docs generate --tags smoke --exclude-tags wip', 'Document smoke requests, minus any also tagged wip')
    .example('$0 docs generate --exclude-tags WIP --no-git-link', 'Hide WIP requests and omit the git link');
};

const resolveEnvironments = (environments, { includeEnvs, excludeEnvs, allEnvs }) => {
  if (allEnvs && includeEnvs.length > 0) {
    return {
      error: {
        message: chalk.red('--all-envs cannot be combined with --envs'),
        exitCode: EXIT_STATUS.ERROR_GENERIC
      }
    };
  }
  const availableEnvNames = new Set(environments.map((env) => env.name));
  const envNotFoundError = (names) => ({
    error: {
      message: chalk.red(`${pluralizeWord(names.length, 'Environment')} not found: `) + chalk.dim(names.join(', ')),
      exitCode: EXIT_STATUS.ERROR_ENV_NOT_FOUND
    }
  });
  const missingEnvs = [...new Set([...includeEnvs, ...excludeEnvs])].filter((name) => !availableEnvNames.has(name));
  if (missingEnvs.length > 0) {
    return envNotFoundError(missingEnvs);
  }
  const excluded = new Set(excludeEnvs);
  if (includeEnvs.length > 0) {
    const envByName = new Map(environments.map((env) => [env.name, env]));
    return { environments: includeEnvs.filter((name) => !excluded.has(name)).map((name) => envByName.get(name)) };
  }
  const base = allEnvs ? environments : [];
  return { environments: base.filter((env) => !excluded.has(env.name)) };
};

const handler = async (argv) => {
  try {
    global.routejaySkippedFiles = [];
    const collectionPath = process.cwd();
    const collection = createCollectionJsonFromPathname(collectionPath);

    collection.name = collection.routejayConfig?.name;
    collection.items = stripRequestItems(collection.items);
    try {
      collection.environments = await loadEnvironments(collectionPath, collection.format);
    } catch (err) {
      console.error(chalk.red('Failed to parse environment file: ') + chalk.dim(err.message));
      process.exit(EXIT_STATUS.ERROR_INVALID_FILE);
    }

    const includeTags = parseListOption(argv.tags);
    const excludeTags = parseListOption(argv.excludeTags);
    const includeEnvs = [...new Set(parseListOption(argv.envs))];
    const excludeEnvs = [...new Set(parseListOption(argv.excludeEnvs))];
    const allEnvs = Boolean(argv.allEnvs);

    const envResolution = resolveEnvironments(collection.environments, { includeEnvs, excludeEnvs, allEnvs });
    if (envResolution.error) {
      console.error(envResolution.error.message);
      process.exit(envResolution.error.exitCode);
    }
    collection.environments = envResolution.environments.map((environment) =>
      resolveEnvironmentInheritance({ environments: collection.environments, targetEnvironment: environment, merge: true })
    );
    const globalVariables = argv.globalEnv ? await loadGlobalVariables(collectionPath, argv.globalEnv) : undefined;

    const gitLinkEnabled = argv.gitLink !== false;
    const gitCollectionUrl = gitLinkEnabled ? getGitRemoteUrl(collectionPath) : undefined;
    if (argv.gitLink === true && !gitCollectionUrl) {
      console.error(chalk.yellow('No git remote \'origin\' found; the git link was omitted.'));
    }

    const { content, hiddenSecrets } = generateApiDocs(
      collection,
      {
        tags: { include: includeTags, exclude: excludeTags },
        gitCollectionUrl,
        collectionVersion: resolveCollectionVersion(collection.routejayConfig, collection.format === 'yml'),
        exportedAt: new Date().toISOString(),
        folderPath: argv.folder ? argv.folder.split('/').filter(Boolean) : undefined,
        format: argv.format,
        globalVariables,
        includeScripts: argv.scripts,
        tryIt: argv.tryIt !== false,
        viewer
      },
      { routejayToOpenCollection }
    );

    const outputPath = path.resolve(argv.output || getApiDocsFileName(collection.name, argv.format));
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.writeFileSync(outputPath, content);

    console.log(chalk.green(`Documentation generated: ${outputPath}`));
    if (hiddenSecrets > 0) {
      console.log(chalk.yellow(`${hiddenSecrets} ${pluralizeWord(hiddenSecrets, 'value')} that looked like a secret left out.`));
    }
    if (global.routejaySkippedFiles.length > 0) {
      console.error(
        chalk.yellow(`${global.routejaySkippedFiles.length} file(s) could not be parsed and were left out of the documentation.`)
      );
    }
  } catch (error) {
    console.error(chalk.red('Failed to generate documentation:'), error.message);
    process.exit(EXIT_STATUS.ERROR_GENERIC);
  }
};

module.exports = { command, desc, builder, handler, resolveEnvironments };
