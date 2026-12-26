const isFolder = (item: DataTransferItem) => Boolean(item.webkitGetAsEntry?.()?.isDirectory);

export const hasFolder = (data: DataTransfer | null): boolean => Array.from(data?.items ?? []).some(isFolder);

export const filesIn = (data: DataTransfer | null): File[] =>
  Array.from(data?.items ?? []).flatMap((item) => {
    const file = item.kind === 'file' && !isFolder(item) ? item.getAsFile() : null;
    return file ? [file] : [];
  });
