import { describe, expect, it } from 'vitest';
import { devAccess, isDevAccount, setDevAccount } from '../core/DevAccess';

describe('개발용 계정 접근', () => {
  it('개발용 계정으로 로그인했을 때만 켜지고, 로그아웃하면 꺼진다', () => {
    expect(isDevAccount()).toBe(false);
    setDevAccount('super@jji.com'); expect(isDevAccount()).toBe(true);
    setDevAccount(null); expect(isDevAccount()).toBe(false);
  });
  it('대소문자와 공백은 무시하고, 다른 계정은 켜지지 않는다', () => {
    setDevAccount(' Super@JJI.com '); expect(isDevAccount()).toBe(true);
    setDevAccount('someone@jji.com'); expect(isDevAccount()).toBe(false);
  });
});

describe('로컬은 로그인 없이 켜진다', () => {
  it('vitest(개발 모드)에서는 로그아웃 상태여도 켜져 있다', () => {
    setDevAccount(null); expect(devAccess()).toBe(true);
  });
});
