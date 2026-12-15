export const MIN_PASSWORD_LENGTH = 8;
export type AuthState = { error?: string } | undefined;

// 只驗證新密碼，不改寫使用者輸入的空白，也不阻擋既有帳號登入。
export function newPasswordError(password: string) {
  if (Array.from(password.trim()).length < MIN_PASSWORD_LENGTH) {
    return `密碼至少需要 ${MIN_PASSWORD_LENGTH} 個字元`;
  }
}
