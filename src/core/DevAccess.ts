/**
 * 개발용 기능(개발용 바로가기 등)을 켜도 되는가.
 * - 로컬(localhost / 개발 서버): 로그인과 상관없이 켠다.
 * - 배포(Vercel 등): 개발용 계정으로 로그인했을 때만 켠다.
 */
const DEV_ACCOUNT_EMAILS = ['super@jji.com'];
const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

const isLocal = (): boolean =>
  import.meta.env.DEV || (typeof location !== 'undefined' && (LOCAL_HOSTS.includes(location.hostname) || location.hostname.endsWith('.localhost')));

let devAccount = false;
/** 로그인 상태가 바뀔 때마다 CloudSystem이 호출한다 (로그아웃이면 null) */
export const setDevAccount = (email: string | null): void => { devAccount = email !== null && DEV_ACCOUNT_EMAILS.includes(email.trim().toLowerCase()); };
/** 지금 개발용 계정으로 로그인해 있는가 (명예의 전당 제외 판단에 쓴다) */
export const isDevAccount = (): boolean => devAccount;
export const devAccess = (): boolean => isLocal() || devAccount;
