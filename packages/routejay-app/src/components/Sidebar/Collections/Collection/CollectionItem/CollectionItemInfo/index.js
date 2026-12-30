import React from 'react';
import Modal from 'components/Modal';
import Help from 'components/Help';
import { getItemKind } from 'utils/collections';
import { APP_NAME } from 'utils/branding';
import { useTranslation } from 'react-i18next';

const CollectionItemInfo = ({ item, onClose }) => {
  const { t } = useTranslation();
  const { name, filename, type } = item;
  const itemKind = getItemKind(item);

  return (
    <Modal
      size="md"
      title={t('SIDEBAR.INFO')}
      handleCancel={onClose}
      hideCancel={true}
      hideFooter={true}
    >
      <div className="w-fit flex flex-col h-full">
        <table className="w-full border-collapse">
          <tbody>
            <tr className="">
              <td className="py-2 px-2 text-left text-muted ">
                {t('SIDEBAR.ITEM_NAME', { context: itemKind })}
              </td>
              <td className="py-2 px-2 text-nowrap truncate max-w-[500px]" title={name}>
                <span className="mr-2">:</span>{name}
              </td>
            </tr>
            <tr className="">
              <td className="py-2 px-2 text-left text-muted flex items-center">
                {type == 'folder' ? t('COMMON.FOLDER_NAME') : t('SIDEBAR.FILE_NAME')}
                <small className="font-normal text-muted ml-1">{t('SIDEBAR.ON_FILESYSTEM')}</small>
                {type == 'folder' ? (
                  <Help width="300">
                    <p>
                      {t('SIDEBAR.THE_NAME_OF_THE_FOLDER_ON')}
                    </p>
                  </Help>
                ) : (
                  <Help width="300">
                    <p>
                      {APP_NAME} {' '}{t('SIDEBAR.SAVES_EACH_REQUEST_AS_A_FILE')}
                    </p>
                  </Help>
                )}
              </td>
              <td className="py-2 px-2 break-all text-nowrap truncate max-w-[500px]" title={filename}>
                <span className="mr-2">:</span>
                {filename}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </Modal>
  );
};

export default CollectionItemInfo;
