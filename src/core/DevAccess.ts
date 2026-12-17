/** 개발용 기능(개발용 바로가기 등)을 켜도 되는 계정. 로그인한 이메일이 여기에 있을 때만 활성화된다. */
const DEV_ACCOUNT_EMAILS = ['super@jji.com'];

let enabled = false;
/** 로그인 상태가 바뀔 때마다 CloudSystem이 호출한다 (로그아웃이면 null) */
export const setDevAccount = (email: string | null): void => { enabled = email !== null && DEV_ACCOUNT_EMAILS.includes(email.trim().toLowerCase()); };
export const devAccess = (): boolean => enabled;
