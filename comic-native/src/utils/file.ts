import RNFS from 'react-native-fs';
import DocumentPicker, { DocumentPickerResponse } from 'react-native-document-picker';
import Share from 'react-native-share';
import { Comic, ImportExportData } from '@/types';

// 将任意导出数据写入 JSON 文件，返回文件路径（导出工具基础函数）
export const writeJsonExport = async (data: unknown, prefix: string): Promise<string> => {
  const exportDir = `${RNFS.DocumentDirectoryPath}/exports`;
  const exists = await RNFS.exists(exportDir);
  if (!exists) {
    await RNFS.mkdir(exportDir);
  }

  const fileName = `${prefix}_${Date.now()}.json`;
  const filePath = `${exportDir}/${fileName}`;

  await RNFS.writeFile(filePath, JSON.stringify(data, null, 2), 'utf8');

  return filePath;
};

// 导出漫画数据为JSON文件
export const exportComics = async (comics: Comic[]): Promise<string> => {
  const data: ImportExportData = {
    comics,
    version: '1.0.0',
    exportDate: new Date().toISOString(),
  };

  return writeJsonExport(data, 'comics_export');
};

// 分享导出的文件
export const shareExportFile = async (filePath: string): Promise<void> => {
  await Share.open({
    title: '导出漫画数据',
    message: '分享漫画数据文件',
    url: `file://${filePath}`,
    type: 'application/json',
  });
};

// 导入漫画数据
export const importComics = async (): Promise<ImportExportData | null> => {
  try {
    const result = await DocumentPicker.pickSingle({
      type: [DocumentPicker.types.json],
      copyTo: 'cachesDirectory',
    });

    const content = await RNFS.readFile(result.uri, 'utf8');
    const data: ImportExportData = JSON.parse(content);

    return data;
  } catch (e) {
    if (DocumentPicker.isCancel(e)) {
      return null;
    }
    throw e;
  }
};

// 导入图片文件
export const importImages = async (): Promise<DocumentPickerResponse[]> => {
  const result = await DocumentPicker.pick({
    type: [DocumentPicker.types.images],
    allowMultiSelection: true,
    copyTo: 'cachesDirectory',
  });
  return result;
};