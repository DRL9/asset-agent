import clsx from "clsx";

import styles from "./StatusMessage.module.css";

export type CheckStatus =
  | { readonly state: "idle" }
  | { readonly state: "running" }
  | { readonly state: "success"; readonly latencyMs: number }
  | { readonly state: "failure"; readonly message: string };

export function StatusMessage({ status }: { readonly status: CheckStatus }) {
  if (status.state === "idle") {
    return null;
  }
  return (
    <div className={styles.region} role="status" aria-live="polite">
      {status.state === "running" ? (
        <p className={clsx(styles.message, styles.running)}>正在验证连接…</p>
      ) : null}
      {status.state === "success" ? (
        <p className={clsx(styles.message, styles.success)}>
          连接成功 ·{" "}
          <span className={styles.latency}>{status.latencyMs}ms</span>
        </p>
      ) : null}
      {status.state === "failure" ? (
        <>
          <p className={clsx(styles.message, styles.failure)}>
            {status.message}
          </p>
          <p className={styles.retryHint}>请检查地址与密钥后重试。</p>
        </>
      ) : null}
    </div>
  );
}
