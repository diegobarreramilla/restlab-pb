const yargs = require('yargs');
const chalk = require('chalk');
const { initializeShellEnv } = require('@routejay/requests');

const { CLI_EPILOGUE, CLI_VERSION } = require('./constants');

const printBanner = () => {
  console.log(chalk.yellow(`Routejay CLI ${CLI_VERSION}`));
};

const run = async () => {
  // Fetch shell environment (useful when CLI is run as subprocess from GUI app or cron)
  await initializeShellEnv();

  const argLength = process.argv.length;
  const commandsToPrintBanner = ['--help', '-h'];

  if (argLength <= 2 || process.argv.find((arg) => commandsToPrintBanner.includes(arg))) {
    printBanner();
  }

  // `bru` stays as an alias of `routejay`, so help always names the main command.
  const { argv } = yargs
    .scriptName('routejay')
    .strict()
    .commandDir('commands')
    .epilogue(CLI_EPILOGUE)
    .usage('Usage: $0 <command> [options]')
    .demandCommand(1, 'Choose a command: run, check, import or docs.')
    .help('h')
    .alias('h', 'help');
};

module.exports = {
  run
};
