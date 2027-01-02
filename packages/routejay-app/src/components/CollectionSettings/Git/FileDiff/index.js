import ContentDiff from 'components/Git/ContentDiff';
import useGitQuery from 'hooks/useGitQuery';
import { useTranslation } from 'react-i18next';

const LABELS = {
  unstaged: ['GIT.DIFF_LAST_COMMIT', 'GIT.DIFF_YOUR_CHANGES'],
  staged: ['GIT.DIFF_LAST_COMMIT', 'GIT.DIFF_STAGED'],
  commit: ['GIT.DIFF_BEFORE', 'GIT.DIFF_AFTER'],
  conflict: ['GIT.DIFF_YOURS', 'GIT.DIFF_THEIRS']
};

/** What changed in one file, read from Git. */
const FileDiff = ({ git, filePath, title, source, commitHash }) => {
  const { t } = useTranslation();
  const { data, loading } = useGitQuery({
    invoke: git.invoke,
    action: 'diff',
    payload: { filePath, source, commitHash },
    version: git.version
  });
  return <ContentDiff data={data} loading={loading} title={title} labels={LABELS[source].map((key) => t(key))} />;
};

export default FileDiff;
