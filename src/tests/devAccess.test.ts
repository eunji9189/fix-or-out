import { describe, expect, it } from 'vitest';
import { devAccess, setDevAccount } from '../core/DevAccess';

describe('개발용 계정 접근', () => {
  it('개발용 계정으로 로그인했을 때만 켜지고, 로그아웃하면 꺼진다', () => {
    expect(devAccess()).toBe(false);
    setDevAccount('super@jji.com'); expect(devAccess()).toBe(true);
    setDevAccount(null); expect(devAccess()).toBe(false);
  });
  it('대소문자와 공백은 무시하고, 다른 계정은 켜지지 않는다', () => {
    setDevAccount(' Super@JJI.com '); expect(devAccess()).toBe(true);
    setDevAccount('someone@jji.com'); expect(devAccess()).toBe(false);
  });
});
