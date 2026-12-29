const os = require('os');
const fs = require('fs-extra');
const { spawn } = require('child_process');
const path = require('path');

async function deleteFileIfExists(filePath) {
  try {
    const exists = await fs.pathExists(filePath);
    if (exists) {
      await fs.remove(filePath);
      console.log(`${filePath} has been successfully deleted.`);
    } else {
      console.log(`${filePath} does not exist.`);
    }
  } catch (err) {
    console.error(`Error while checking the existence of ${filePath}: ${err}`);
  }
}

async function copyFolderIfExists(srcPath, destPath) {
  try {
    const exists = await fs.pathExists(srcPath);
    if (exists) {
      await fs.copy(srcPath, destPath);
      console.log(`${srcPath} has been successfully copied.`);
    } else {
      console.log(`${srcPath} was not copied as it does not exist.`);
    }
  } catch (err) {
    console.error(`Error while checking the existence of ${srcPath}: ${err}`);
  }
}

async function removeSourceMapFiles(directory) {
  try {
    const files = await fs.readdir(directory);
    for (const file of files) {
      if (file.endsWith('.map')) {
        const filePath = path.join(directory, file);
        await fs.remove(filePath);
        console.log(`${filePath} has been successfully deleted.`);
      }
    }
  } catch (error) {
    console.error(`Error while deleting .map files: ${error}`);
  }
}

async function execCommandWithOutput(command) {
  return new Promise((resolve, reject) => {
    // spawn is not callback-style: a promisified spawn never settled, so the exit
    // handlers below were never attached and failed builds ended with code 0
    const childProcess = spawn(command, {
      stdio: 'inherit',
      shell: true
    });
    childProcess.on('error', (error) => {
      reject(error);
    });
    childProcess.on('exit', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`Command exited with code ${code}.`));
      }
    });
  });
}

async function main() {
  try {
    // Remove out directory
    await deleteFileIfExists('packages/routejay-electron/out');

    // Remove web directory
    await deleteFileIfExists('packages/routejay-electron/web');

    // Create a new web directory
    await fs.ensureDir('packages/routejay-electron/web');
    console.log('The directory has been created successfully!');

    // Copy build
    await copyFolderIfExists('packages/routejay-app/dist', 'packages/routejay-electron/web');

    // Update static paths
    const files = await fs.readdir('packages/routejay-electron/web');
    for (const file of files) {
      if (file.endsWith('.html')) {
        let content = await fs.readFile(`packages/routejay-electron/web/${file}`, 'utf8');
        content = content.replace(/(["'])\/static/g, '$1./static');
        await fs.writeFile(`packages/routejay-electron/web/${file}`, content);
      }
    }

    // update font load paths
    const cssDir = path.join('packages/routejay-electron/web/static/css');
    try {
      const cssFiles = await fs.readdir(cssDir);
      for (const file of cssFiles) {
        if (file.endsWith('.css')) {
          const filePath = path.join(cssDir, file);
          let content = await fs.readFile(filePath, 'utf8');
          content = content.replace(/\(\/static\/font/g, '(../../static/font');
          await fs.writeFile(filePath, content);
        }
      }
    } catch (error) {
      console.error(`Error updating font paths: ${error}`);
    }

    // Remove sourcemaps
    await removeSourceMapFiles('packages/routejay-electron/web');

    // Run npm dist command
    console.log('Building the Electron distribution');

    // Determine the OS and set the appropriate argument
    let osArg;
    if (os.platform() === 'win32') {
      osArg = 'win';
    } else if (os.platform() === 'darwin') {
      osArg = 'mac';
    } else {
      osArg = 'linux';
    }

    // Extra arguments go to electron-builder, e.g. `--publish never` in CI
    const builderArgs = process.argv.slice(2).join(' ');
    await execCommandWithOutput(`npm run dist:${osArg} --workspace=packages/routejay-electron${builderArgs ? ` -- ${builderArgs}` : ''}`);
  } catch (error) {
    console.error('An error occurred:', error);
    // A failed build must fail the command, or CI would publish nothing as success
    process.exitCode = 1;
  }
}

main();
