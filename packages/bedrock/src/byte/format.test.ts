import { byteSizeFormat, getDefaultFormat } from './format';

describe('getDefaultFormat', () => {
  it('should return b for values less than 0.1KB', () => {
    expect(getDefaultFormat(100)).toBe('b');
  });

  it('should return kb for values between 0.1KB and 0.1MB', () => {
    expect(getDefaultFormat(1024)).toBe('kb');
    expect(getDefaultFormat(10 * 1024)).toBe('kb');
  });

  it('should return mb for values between 0.1MB and 1GB', () => {
    expect(getDefaultFormat(1024 * 1024)).toBe('mb');
    expect(getDefaultFormat(100 * 1024 * 1024)).toBe('mb');
  });

  it('should return gb for values between 1GB and 1TB', () => {
    expect(getDefaultFormat(2 * 1024 * 1024 * 1024)).toBe('gb');
  });

  it('should return tb for values greater than 1TB', () => {
    expect(getDefaultFormat(2 * 1024 * 1024 * 1024 * 1024)).toBe('tb');
  });
});

describe('byteSizeFormat', () => {
  it('should format bytes correctly', () => {
    expect(byteSizeFormat(100, 'b')).toBe('100B');
    expect(byteSizeFormat(100.123, 'b')).toBe('100.12B');
  });

  it('should format kilobytes correctly', () => {
    expect(byteSizeFormat(1024, 'kb')).toBe('1KB');
    expect(byteSizeFormat(1536, 'kb')).toBe('1.50KB');
  });

  it('should format megabytes correctly', () => {
    expect(byteSizeFormat(1024 * 1024, 'mb')).toBe('1MB');
    expect(byteSizeFormat(1.5 * 1024 * 1024, 'mb')).toBe('1.50MB');
  });

  it('should format gigabytes correctly', () => {
    expect(byteSizeFormat(1024 * 1024 * 1024, 'gb')).toBe('1GB');
    expect(byteSizeFormat(2.5 * 1024 * 1024 * 1024, 'gb')).toBe('2.50GB');
  });

  it('should format terabytes correctly', () => {
    expect(byteSizeFormat(1024 * 1024 * 1024 * 1024, 'tb')).toBe('1TB');
    expect(byteSizeFormat(1.5 * 1024 * 1024 * 1024 * 1024, 'tb')).toBe('1.50TB');
  });

  it('should use default format when no format is specified', () => {
    expect(byteSizeFormat(100)).toBe('100B');
    expect(byteSizeFormat(1024 * 100)).toBe('100KB');
    expect(byteSizeFormat(1024 * 1024 * 100)).toBe('100MB');
    expect(byteSizeFormat(1024 * 1024 * 1024 * 2)).toBe('2GB');
  });

  it('should remove .00 from formatted values', () => {
    expect(byteSizeFormat(1024 * 1024, 'mb')).toBe('1MB');
    expect(byteSizeFormat(2000, 'b')).toBe('2000B');
  });
});
