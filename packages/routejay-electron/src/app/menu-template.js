const { ipcMain, shell } = require('electron');
const os = require('os');
const { BrowserWindow } = require('electron');
const { version } = require('../../package.json');
const aboutRoutejay = require('./about-routejay');
const { APP_NAME, DOCS_URL } = require('../branding');
const { t } = require('../i18n');

// Built on each call, so a change of language rebuilds the menu in it. Electron does not translate the
// labels of its roles on Linux and Windows, so each role names its own.
const buildMenuTemplate = () => [
  {
    label: t('MENU.COLLECTION'),
    submenu: [
      {
        label: t('MENU.OPEN_COLLECTION'),
        click() {
          ipcMain.emit('menu:open-collection');
        }
      },
      {
        label: t('MENU.OPEN_RECENT'),
        role: 'recentdocuments',
        visible: os.platform() == 'darwin',
        submenu: [
          {
            label: t('MENU.CLEAR_RECENT'),
            role: 'clearrecentdocuments'
          }
        ]
      },
      { type: 'separator' },
      {
        label: t('MENU.QUIT'),
        click() {
          ipcMain.emit('main:start-quit-flow');
        }
      },
      {
        label: t('MENU.FORCE_QUIT'),
        click() {
          process.exit();
        }
      }
    ]
  },
  {
    label: t('MENU.EDIT'),
    submenu: [
      { role: 'undo', label: t('MENU.UNDO') },
      { role: 'redo', label: t('MENU.REDO') },
      { type: 'separator' },
      { role: 'cut', label: t('MENU.CUT') },
      { role: 'copy', label: t('MENU.COPY') },
      { role: 'paste', label: t('MENU.PASTE') },
      { role: 'selectAll', label: t('MENU.SELECT_ALL') },
      { type: 'separator' },
      { role: 'hide', label: t('MENU.HIDE', { appName: APP_NAME }) },
      { role: 'hideOthers', label: t('MENU.HIDE_OTHERS') }
    ]
  },
  {
    label: t('MENU.VIEW'),
    submenu: [
      { role: 'toggledevtools', label: t('MENU.TOGGLE_DEVELOPER_TOOLS') },
      { type: 'separator' },
      {
        label: t('MENU.ACTUAL_SIZE'),
        accelerator: 'CommandOrControl+0',
        registerAccelerator: false,
        click() {
          ipcMain.emit('menu:reset-zoom');
        }
      },
      {
        label: t('MENU.ZOOM_IN'),
        accelerator: 'CommandOrControl+Plus',
        registerAccelerator: false,
        click() {
          ipcMain.emit('menu:zoom-in');
        }
      },
      {
        label: t('MENU.ZOOM_OUT'),
        accelerator: 'CommandOrControl+-',
        registerAccelerator: false,
        click() {
          ipcMain.emit('menu:zoom-out');
        }
      },
      { type: 'separator' },
      { role: 'togglefullscreen', label: t('MENU.TOGGLE_FULL_SCREEN') }
    ]
  },
  {
    role: 'window',
    label: t('MENU.WINDOW'),
    submenu: [
      { role: 'minimize', label: t('MENU.MINIMIZE') },
      { role: 'close', label: t('MENU.CLOSE'), accelerator: 'CommandOrControl+Shift+Q' }
    ]
  },
  {
    role: 'help',
    label: t('MENU.HELP'),
    submenu: [
      {
        label: t('MENU.ABOUT', { appName: APP_NAME }),
        click: () => {
          const aboutWindow = new BrowserWindow({
            width: 350,
            height: 250,
            webPreferences: {
              nodeIntegration: false
            }
          });
          aboutWindow.removeMenu();
          aboutWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(aboutRoutejay({ version }))}`);
        }
      },
      {
        label: t('MENU.DOCUMENTATION'),
        click: () => shell.openExternal(DOCS_URL)
      },
      {
        label: t('MENU.CHECK_FOR_UPDATES'),
        click: () => ipcMain.emit('main:open-preferences', { tab: 'updates' })
      },
      {
        label: t('MENU.COPY_DIAGNOSTIC_INFORMATION'),
        click: () => ipcMain.emit('main:open-preferences', { tab: 'support' })
      }
    ]
  }
];

module.exports = buildMenuTemplate;
