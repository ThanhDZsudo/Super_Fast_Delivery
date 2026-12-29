import { useCallback, useRef, useState } from 'react';
import { backendApi } from '../services/apiClient';

const TEST_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

function buildTestSvg(code: string): string {
  const chars = code
    .split('')
    .map(
      (ch, i) =>
        `<text x="${28 + i * 36}" y="40" font-family="monospace" font-size="26" font-weight="bold" fill="#0F4C81">${ch}</text>`,
    )
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="210" height="62" viewBox="0 0 210 62"><rect width="210" height="62" rx="8" fill="#F8FAFC"/>${chars}</svg>`;
}

export function extractTestCaptchaCodeFromSvg(svg: string): string {
  const matches = Array.from(svg.matchAll(/>([23456789A-Z])<\/text>/g));
  return matches.map((m) => m[1]).join('');
}

export function useCaptchaChallenge() {
  const mode = (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE;
  const isTest = mode === 'test';

  const [captchaId, setCaptchaId] = useState('');
  const [imageSvg, setImageSvg] = useState('');
  const [captchaLoading, setCaptchaLoading] = useState(false);
  const [captchaLoadError, setCaptchaLoadError] = useState<string | null>(null);
  const testCodeRef = useRef<string>('');

  const loadCaptcha = useCallback(async () => {
    setCaptchaLoading(true);
    setCaptchaLoadError(null);
    setImageSvg('');
    testCodeRef.current = '';
    try {
      const challenge = await backendApi.getCaptcha();
      setCaptchaId(challenge.captchaId);
      setImageSvg(challenge.imageSvg);
      testCodeRef.current = isTest ? extractTestCaptchaCodeFromSvg(challenge.imageSvg) : '';
    } catch {
      if (isTest) {
        let code = '';
        for (let i = 0; i < 5; i += 1) {
          code += TEST_ALPHABET[Math.floor(Math.random() * TEST_ALPHABET.length)];
        }
        testCodeRef.current = code;
        setCaptchaId(`test-cap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
        setImageSvg(buildTestSvg(code));
      } else {
        setCaptchaId('');
        setImageSvg('');
        setCaptchaLoadError('Không thể tải mã CAPTCHA từ máy chủ. Vui lòng thử lại.');
      }
    } finally {
      setCaptchaLoading(false);
    }
  }, [isTest]);

  const verifyTestCaptcha = useCallback((submitted: string): boolean => {
    if (!isTest || !testCodeRef.current) return false;
    return submitted.trim().toUpperCase() === testCodeRef.current;
  }, [isTest]);

  return {
    isTest,
    captchaId,
    imageSvg,
    captchaLoading,
    captchaLoadError,
    loadCaptcha,
    verifyTestCaptcha,
  };
}
