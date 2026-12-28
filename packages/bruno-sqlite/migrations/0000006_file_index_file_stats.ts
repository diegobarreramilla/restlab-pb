export const up = (): string => {
  return `
    ALTER TABLE file_index_entries ADD COLUMN size INTEGER;
    ALTER TABLE file_index_entries ADD COLUMN ctime INTEGER;
  `;
};

export const down = (): string => {
  return `
    ALTER TABLE file_index_entries DROP COLUMN ctime;
    ALTER TABLE file_index_entries DROP COLUMN size;
  `;
};
