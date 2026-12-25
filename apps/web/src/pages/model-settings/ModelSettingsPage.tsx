import { useEffect, useState, type FormEvent } from "react";

import { Button } from "@/components/Button.tsx";
import { Field } from "@/components/Field.tsx";
import {
  StatusMessage,
  type CheckStatus,
} from "@/components/StatusMessage.tsx";
import { ThemeToggle } from "@/components/ThemeToggle.tsx";
import {
  ApiError,
  defaultModelConfigApi,
  type ModelConfigApi,
  type ModelConfigView,
} from "./services/model-config-api.ts";
import {
  validateModelConfigForm,
  type ModelConfigForm,
} from "./services/model-config.ts";

import styles from "./ModelSettingsPage.module.css";

const EMPTY_FORM: ModelConfigForm = { baseUrl: "", apiKey: "", modelId: "" };

const SAVED_TIME_FORMAT = new Intl.DateTimeFormat("zh-CN", {
  hour: "2-digit",
  minute: "2-digit",
});

interface ModelSettingsPageProps {
  readonly api?: ModelConfigApi;
}

type Phase =
  "loading" | "ready" | "load-failed" | "no-provider" | "multi-provider";

export function ModelSettingsPage({
  api = defaultModelConfigApi,
}: ModelSettingsPageProps) {
  const [phase, setPhase] = useState<Phase>("loading");
  const [providerId, setProviderId] = useState<string | null>(null);
  const [saved, setSaved] = useState<ModelConfigView | null>(null);
  const [form, setForm] = useState<ModelConfigForm>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [checkStatus, setCheckStatus] = useState<CheckStatus>({
    state: "idle",
  });
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .listProviders()
      .then((providers) => {
        if (cancelled) {
          return;
        }
        // 单提供商装配：直接进入其配置；多/零提供商属于装配形态问题，提示而不猜测。
        if (providers.length === 0) {
          setPhase("no-provider");
          return;
        }
        if (providers.length > 1) {
          setPhase("multi-provider");
          return;
        }
        const id = providers[0].id;
        setProviderId(id);
        return api.loadConfig(id).then((view) => {
          if (cancelled) {
            return;
          }
          if (view) {
            setSaved(view);
            setForm({
              baseUrl: view.baseUrl,
              apiKey: "",
              modelId: view.modelId,
            });
          }
          setPhase("ready");
        });
      })
      .catch(() => {
        if (!cancelled) {
          setPhase("load-failed");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [api]);

  const updateField = (name: keyof ModelConfigForm) => (value: string) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    setFieldErrors((prev) => {
      if (!(name in prev)) {
        return prev;
      }
      const next = { ...prev };
      delete next[name];
      return next;
    });
    // 连接验证结果对应的是验证那一刻的表单值，字段变更后即过期（进行中的验证除外）。
    setCheckStatus((prev) =>
      prev.state === "running" ? prev : { state: "idle" },
    );
  };

  const hasStoredKey = saved !== null;

  const runCheck = async () => {
    if (providerId === null) {
      return;
    }
    const errors = validateModelConfigForm(form, hasStoredKey);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }
    setCheckStatus({ state: "running" });
    try {
      const result = await api.check(providerId, {
        baseUrl: form.baseUrl.trim(),
        apiKey: form.apiKey.trim() === "" ? undefined : form.apiKey.trim(),
      });
      setCheckStatus(
        result.ok
          ? { state: "success", latencyMs: result.latencyMs }
          : { state: "failure", message: result.error.message },
      );
    } catch (error) {
      setCheckStatus({
        state: "failure",
        message: error instanceof Error ? error.message : "验证失败",
      });
    }
  };

  const save = async () => {
    if (providerId === null) {
      return;
    }
    const errors = validateModelConfigForm(form, hasStoredKey);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }
    setSaving(true);
    setSaveMessage(null);
    try {
      const view = await api.saveConfig(providerId, {
        baseUrl: form.baseUrl.trim(),
        modelId: form.modelId.trim(),
        apiKey: form.apiKey.trim() === "" ? undefined : form.apiKey.trim(),
      });
      setSaved(view);
      setForm((prev) => ({ ...prev, apiKey: "" }));
      setSaveMessage({
        tone: "ok",
        text: `已保存 · ${SAVED_TIME_FORMAT.format(new Date(view.savedAt))}`,
      });
    } catch (error) {
      if (error instanceof ApiError && error.fields) {
        setFieldErrors(error.fields);
      }
      setSaveMessage({
        tone: "error",
        text: error instanceof Error ? error.message : "保存失败",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>模型服务配置</h1>
          <p className={styles.subtitle}>
            {phase === "ready" && !saved
              ? "填写模型服务的连接信息，保存后即可开始使用。"
              : "管理用于研究与对话的模型服务连接。"}
          </p>
        </div>
        <ThemeToggle />
      </header>

      {phase === "loading" ? (
        <p className={styles.phase}>正在加载配置…</p>
      ) : null}
      {phase === "load-failed" ? (
        <p className={styles.phase} role="alert">
          无法连接本地服务，请确认服务已启动后刷新重试。
        </p>
      ) : null}
      {phase === "no-provider" ? (
        <p className={styles.phase}>未装配模型提供商插件。</p>
      ) : null}
      {phase === "multi-provider" ? (
        <p className={styles.phase}>
          已装配多个模型提供商，选择界面将在后续版本提供。
        </p>
      ) : null}

      {phase === "ready" ? (
        <form
          className={styles.form}
          noValidate
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            void save();
          }}
        >
          <Field
            id="model-base-url"
            label="API 地址"
            placeholder="https://api.deepseek.com/v1"
            value={form.baseUrl}
            onChange={updateField("baseUrl")}
            error={fieldErrors.baseUrl}
          />
          <Field
            id="model-api-key"
            label="密钥"
            type="password"
            placeholder="sk-…"
            autoComplete="off"
            hint={
              saved
                ? `已保存（${saved.apiKeyMasked}），留空保持不变`
                : undefined
            }
            value={form.apiKey}
            onChange={updateField("apiKey")}
            error={fieldErrors.apiKey}
          />
          <Field
            id="model-id"
            label="模型"
            placeholder="deepseek-chat"
            value={form.modelId}
            onChange={updateField("modelId")}
            error={fieldErrors.modelId}
          />
          <div className={styles.actions}>
            <Button
              variant="secondary"
              loading={checkStatus.state === "running"}
              onClick={() => {
                void runCheck();
              }}
            >
              测试连接
            </Button>
            <Button variant="primary" type="submit" loading={saving}>
              保存
            </Button>
            {saveMessage ? (
              <span
                className={
                  saveMessage.tone === "ok"
                    ? styles.savedNote
                    : styles.errorNote
                }
                role="status"
              >
                {saveMessage.text}
              </span>
            ) : null}
          </div>
          <StatusMessage status={checkStatus} />
        </form>
      ) : null}
    </main>
  );
}
