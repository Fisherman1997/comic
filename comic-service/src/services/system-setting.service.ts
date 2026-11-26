import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SystemSetting } from '../entities/system-setting.entity';

export const DEFAULT_SETTINGS: Record<string, string> = {
  siteName: 'Comic Viewer',
  registrationEnabled: 'true',
  uploadReviewEnabled: 'false',
  maxUploadSizeMb: '20',
  maxFilesPerUpload: '500',
  announcement: '',
};

@Injectable()
export class SystemSettingService {
  constructor(
    @InjectRepository(SystemSetting)
    private readonly repository: Repository<SystemSetting>,
  ) {}

  async getAll(): Promise<Record<string, string>> {
    const rows = await this.repository.find();
    const result: Record<string, string> = { ...DEFAULT_SETTINGS };
    for (const row of rows) {
      result[row.key] = row.value ?? '';
    }
    return result;
  }

  async get(key: string): Promise<string> {
    const row = await this.repository.findOne({ where: { key } });
    return row?.value ?? DEFAULT_SETTINGS[key] ?? '';
  }

  async isEnabled(key: string, fallback = false): Promise<boolean> {
    const value = await this.get(key);
    if (value === '') {
      return fallback;
    }
    return value === 'true' || value === '1';
  }

  async setMany(
    values: Record<string, string>,
  ): Promise<Record<string, string>> {
    for (const [key, value] of Object.entries(values)) {
      await this.repository.save(
        this.repository.create({
          key,
          value: String(value ?? ''),
          description: DEFAULT_SETTINGS[key] !== undefined ? key : undefined,
        }),
      );
    }
    return this.getAll();
  }
}
