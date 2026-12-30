require('dotenv').config({ path: process.env.DOTENV_PATH });
const fs = require('fs');
const path = require('path');

const notarizeApp = async function (params) {
  if (process.platform !== 'darwin') {
    return;
  }

  // Notarization needs Routejay's own Apple developer account; a build without it is simply not notarized.
  const { APPLE_ID, APPLE_ID_PASSWORD, APPLE_TEAM_ID: teamId } = process.env;
  if (!APPLE_ID || !APPLE_ID_PASSWORD || !teamId) {
    console.log('Skipping notarization: APPLE_ID, APPLE_ID_PASSWORD and APPLE_TEAM_ID are not all set.');
    return;
  }

  const appId = params.packager.appInfo.id;
  const appPath = path.join(params.appOutDir, `${params.packager.appInfo.productFilename}.app`);
  if (!fs.existsSync(appPath)) {
    console.error(`Cannot find application at: ${appPath}`);
    return;
  }

  console.log(`Notarizing ${appId} found at ${appPath} using Apple ID ${APPLE_ID}`);
  try {
    // @electron/notarize is ESM-only
    const { notarize } = await import('@electron/notarize');
    await notarize({
      appPath: appPath,
      appleId: APPLE_ID,
      appleIdPassword: APPLE_ID_PASSWORD,
      teamId: teamId
    });
  } catch (error) {
    console.error(error);
  }

  console.log(`Done notarizing ${appPath}`);
};

module.exports = notarizeApp;
