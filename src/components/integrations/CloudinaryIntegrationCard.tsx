import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  CheckCircle2,
  Cloud,
  Eye,
  EyeOff,
  FileCheck2,
  HelpCircle,
  KeyRound,
  Lock,
  PlugZap,
  Save,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ApiError, apiFetch } from '../../lib/api';
import { AppLoader } from '../common/AppLoader';
import type {
  CloudinaryIntegrationConfig,
  CloudinaryTestResult,
  IntegrationsSummaryResponse,
} from '../../types/pharmacy';

interface CloudinaryFormState {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  folder: string;
  uploadPreset: string;
  isEnabled: boolean;
}

const DEFAULT_CLOUDINARY_FOLDER = 'med-desk';

const emptyForm: CloudinaryFormState = {
  cloudName: '',
  apiKey: '',
  apiSecret: '',
  folder: DEFAULT_CLOUDINARY_FOLDER,
  uploadPreset: '',
  isEnabled: true,
};

function getStatusBadge(config?: CloudinaryIntegrationConfig) {
  if (!config || !config.isConfigured) {
    return {
      label: 'Not Configured',
      classes: 'bg-slate-100 text-slate-600 border-slate-200',
    };
  }
  if (!config.isEnabled) {
    return {
      label: 'Disabled',
      classes: 'bg-slate-100 text-slate-700 border-slate-300',
    };
  }
  if (config.lastTestStatus === 'CONNECTED') {
    return {
      label: 'Connected',
      classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    };
  }
  if (config.lastTestStatus === 'FAILED') {
    return {
      label: 'Connection Failed',
      classes: 'bg-rose-50 text-rose-700 border-rose-200',
    };
  }
  return {
    label: 'Configured (Untested)',
    classes: 'bg-amber-50 text-amber-800 border-amber-200',
  };
}

export function CloudinaryIntegrationCard() {
  const { user } = useAuth();
  const isOwner = user?.role === 'OWNER';
  const queryClient = useQueryClient();

  const [form, setForm] = useState<CloudinaryFormState>(emptyForm);
  const [showSecret, setShowSecret] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );
  const [testResult, setTestResult] = useState<CloudinaryTestResult | null>(null);

  const summaryQuery = useQuery({
    queryKey: ['integrations-summary'],
    queryFn: () => apiFetch<IntegrationsSummaryResponse>('/integrations'),
  });

  const detailQuery = useQuery({
    queryKey: ['integration-cloudinary'],
    queryFn: () => apiFetch<CloudinaryIntegrationConfig>('/integrations/cloudinary'),
    enabled: isOwner,
  });

  const config = isOwner ? detailQuery.data : summaryQuery.data?.cloudinary;
  const isLoading = isOwner ? detailQuery.isLoading : summaryQuery.isLoading;

  useEffect(() => {
    if (!isOwner || !detailQuery.data) return;
    const c = detailQuery.data;
    setForm({
      cloudName: c.cloudName ?? '',
      apiKey: '',
      apiSecret: '',
      folder: c.folder ?? DEFAULT_CLOUDINARY_FOLDER,
      uploadPreset: c.uploadPreset ?? '',
      isEnabled: c.isConfigured ? c.isEnabled : true,
    });
  }, [isOwner, detailQuery.data]);

  const saveMutation = useMutation({
    mutationFn: (payload: CloudinaryFormState) =>
      apiFetch<CloudinaryIntegrationConfig>('/integrations/cloudinary', {
        method: 'PUT',
        body: JSON.stringify({
          cloudName: payload.cloudName.trim(),
          ...(payload.apiKey.trim() ? { apiKey: payload.apiKey.trim() } : {}),
          ...(payload.apiSecret.trim() ? { apiSecret: payload.apiSecret.trim() } : {}),
          folder: payload.folder.trim() || DEFAULT_CLOUDINARY_FOLDER,
          uploadPreset: payload.uploadPreset.trim() || null,
          isEnabled: payload.isEnabled,
        }),
      }),
    onSuccess: (saved) => {
      queryClient.setQueryData(['integration-cloudinary'], saved);
      queryClient.invalidateQueries({ queryKey: ['integrations-summary'] });
      queryClient.invalidateQueries({ queryKey: ['audit-logs'] });
      setForm((prev) => ({ ...prev, apiKey: '', apiSecret: '' }));
      setTestResult(null);
      setNotice({
        type: 'success',
        text: 'Cloudinary credentials encrypted and saved successfully.',
      });
    },
    onError: (err) => {
      setNotice({
        type: 'error',
        text:
          err instanceof ApiError
            ? err.message
            : 'Unable to save Cloudinary configuration.',
      });
    },
  });

  const testMutation = useMutation({
    mutationFn: () =>
      apiFetch<CloudinaryTestResult>('/integrations/cloudinary/test', {
        method: 'POST',
        body: JSON.stringify({
          ...(form.cloudName.trim() ? { cloudName: form.cloudName.trim() } : {}),
          ...(form.apiKey.trim() ? { apiKey: form.apiKey.trim() } : {}),
          ...(form.apiSecret.trim() ? { apiSecret: form.apiSecret.trim() } : {}),
        }),
      }),
    onSuccess: (result) => {
      setTestResult(result);
      setNotice(null);
      queryClient.invalidateQueries({ queryKey: ['integration-cloudinary'] });
      queryClient.invalidateQueries({ queryKey: ['integrations-summary'] });
    },
    onError: (err) => {
      setTestResult(null);
      setNotice({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to test connection.',
      });
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: () =>
      apiFetch<CloudinaryIntegrationConfig>('/integrations/cloudinary', {
        method: 'DELETE',
      }),
    onSuccess: (resetConfig) => {
      queryClient.setQueryData(['integration-cloudinary'], resetConfig);
      queryClient.invalidateQueries({ queryKey: ['integrations-summary'] });
      queryClient.invalidateQueries({ queryKey: ['audit-logs'] });
      setForm(emptyForm);
      setConfirmDisconnect(false);
      setTestResult(null);
      setNotice({
        type: 'success',
        text: 'Cloudinary integration disconnected and stored credentials removed.',
      });
    },
    onError: (err) => {
      setConfirmDisconnect(false);
      setNotice({
        type: 'error',
        text:
          err instanceof ApiError ? err.message : 'Unable to disconnect Cloudinary.',
      });
    },
  });

  function updateField<K extends keyof CloudinaryFormState>(
    key: K,
    value: CloudinaryFormState[K],
  ) {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (notice) setNotice(null);
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    saveMutation.mutate(form);
  }

  const badge = getStatusBadge(config);
  const busy =
    saveMutation.isPending || testMutation.isPending || disconnectMutation.isPending;

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-4 py-4 sm:px-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-sky-200 bg-sky-50 text-sky-700">
            <Cloud className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900">Cloudinary Document Vault</h2>
              <span
                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badge.classes}`}
              >
                {badge.label}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Connect your own Cloudinary account to securely store Drug Licenses, GST certificates, shop registrations, and track document expiry dates.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowGuide((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <HelpCircle className="h-3.5 w-3.5 text-teal-700" />
          <span>{showGuide ? 'Hide Setup Guide' : 'Setup Guide'}</span>
        </button>
      </div>

      {/* Collapsible Setup Guide */}
      {showGuide && (
        <div className="border-b border-slate-100 bg-slate-50/80 px-4 py-3 text-xs text-slate-600 sm:px-5">
          <div className="font-semibold text-slate-800">
            Where to find your Cloudinary API credentials:
          </div>
          <ol className="mt-1.5 list-decimal space-y-1 pl-4">
            <li>Sign in to your Cloudinary Console and open Programmable Media Dashboard.</li>
            <li>Copy your <span className="font-semibold text-slate-800">Cloud Name</span> from Account Details.</li>
            <li>Open <span className="font-semibold text-slate-800">Settings → API Keys</span> to copy your <span className="font-semibold text-slate-800">API Key</span> and <span className="font-semibold text-slate-800">API Secret</span>.</li>
            <li>Paste them below, click <span className="font-semibold text-slate-800">Test Connection</span>, and save. Your API Secret is encrypted with AES-256-GCM before storage.</li>
          </ol>
        </div>
      )}

      {isLoading ? (
        <div className="flex justify-center p-8">
          <AppLoader label="Loading Cloudinary configuration..." />
        </div>
      ) : !isOwner ? (
        <div className="p-4 sm:p-5 space-y-3">
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs text-amber-800">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <div className="font-semibold">Owner access required</div>
              <p className="mt-0.5 text-amber-700">
                Only Pharmacy Owners can configure or modify Cloudinary API keys. Contact your pharmacy owner to enable or update document storage credentials.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-xs sm:grid-cols-3">
            <div>
              <div className="text-slate-500">Status</div>
              <div className="mt-0.5 font-semibold text-slate-900">
                {config?.isConfigured
                  ? config.isEnabled
                    ? 'Configured & Active'
                    : 'Configured (Disabled)'
                  : 'Not Configured'}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Last Connection Check</div>
              <div className="mt-0.5 font-semibold text-slate-900">
                {config?.lastTestStatus ?? 'Not tested yet'}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Last Updated</div>
              <div className="mt-0.5 font-semibold text-slate-900">
                {config?.updatedAt
                  ? new Date(config.updatedAt).toLocaleDateString('en-IN')
                  : '—'}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSave} className="p-4 sm:p-5 space-y-4">
          {/* Existing stored credentials strip */}
          {config?.isConfigured && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-teal-200/80 bg-teal-50/50 px-3.5 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-700">
                <span className="inline-flex items-center gap-1.5 font-semibold text-teal-900">
                  <KeyRound className="h-3.5 w-3.5 text-teal-700" />
                  Stored Key: <span className="font-mono">{config.apiKeyMasked ?? '••••'}</span>
                </span>
                <span className="text-slate-600">
                  Secret: <span className="font-medium text-emerald-700">Encrypted (AES-256)</span>
                </span>
                {config.configuredBy && (
                  <span className="text-slate-500">
                    Updated by @{config.configuredBy.username}
                  </span>
                )}
              </div>
              {config.lastTestedAt && (
                <span className="text-[11px] text-slate-500">
                  Last tested {new Date(config.lastTestedAt).toLocaleString('en-IN')}
                </span>
              )}
            </div>
          )}

          {/* Enable / Disable toggle */}
          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5">
            <div>
              <div className="text-xs font-semibold text-slate-900">
                Enable Cloudinary Integration
              </div>
              <div className="text-[11px] text-slate-500">
                Allow this pharmacy to upload and verify business compliance documents using Cloudinary.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={form.isEnabled}
              onClick={() => updateField('isEnabled', !form.isEnabled)}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                form.isEnabled ? 'bg-teal-700' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                  form.isEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Credentials form fields */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="cloudinary-cloud-name"
                className="block text-xs font-semibold text-slate-700"
              >
                Cloud Name *
              </label>
              <input
                id="cloudinary-cloud-name"
                type="text"
                required
                value={form.cloudName}
                onChange={(e) => updateField('cloudName', e.target.value)}
                placeholder="e.g. dxy12ab3c"
                autoComplete="off"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/15"
              />
            </div>

            <div>
              <label
                htmlFor="cloudinary-folder"
                className="block text-xs font-semibold text-slate-700"
              >
                Default Upload Folder
              </label>
              <input
                id="cloudinary-folder"
                type="text"
                value={form.folder}
                onChange={(e) => updateField('folder', e.target.value)}
                placeholder={DEFAULT_CLOUDINARY_FOLDER}
                autoComplete="off"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/15"
              />
            </div>

            <div>
              <label
                htmlFor="cloudinary-api-key"
                className="block text-xs font-semibold text-slate-700"
              >
                API Key {config?.isConfigured ? '(optional on update)' : '*'}
              </label>
              <input
                id="cloudinary-api-key"
                type="text"
                required={!config?.isConfigured}
                value={form.apiKey}
                onChange={(e) => updateField('apiKey', e.target.value)}
                placeholder={
                  config?.isConfigured
                    ? `Current: ${config.apiKeyMasked ?? 'saved'} — leave blank to keep`
                    : 'Enter Cloudinary API Key'
                }
                autoComplete="off"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/15"
              />
            </div>

            <div>
              <label
                htmlFor="cloudinary-api-secret"
                className="block text-xs font-semibold text-slate-700"
              >
                API Secret {config?.isConfigured ? '(optional on update)' : '*'}
              </label>
              <div className="relative mt-1">
                <input
                  id="cloudinary-api-secret"
                  type={showSecret ? 'text' : 'password'}
                  required={!config?.isConfigured}
                  value={form.apiSecret}
                  onChange={(e) => updateField('apiSecret', e.target.value)}
                  placeholder={
                    config?.hasApiSecret
                      ? 'Leave blank to keep stored encrypted secret'
                      : 'Enter Cloudinary API Secret'
                  }
                  autoComplete="new-password"
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-3 pr-9 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/15"
                />
                <button
                  type="button"
                  onClick={() => setShowSecret((prev) => !prev)}
                  aria-label={showSecret ? 'Hide API secret' : 'Show API secret'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                >
                  {showSecret ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="cloudinary-preset"
                className="block text-xs font-semibold text-slate-700"
              >
                Upload Preset (Optional)
              </label>
              <input
                id="cloudinary-preset"
                type="text"
                value={form.uploadPreset}
                onChange={(e) => updateField('uploadPreset', e.target.value)}
                placeholder="Optional signed/custom upload preset name"
                autoComplete="off"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/15"
              />
            </div>
          </div>

          {/* Live / persisted test feedback */}
          {testResult && (
            <div
              className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs ${
                testResult.ok
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-700'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              )}
              <div>
                <div className="font-semibold">
                  {testResult.ok ? 'Connection Verified' : 'Connection Test Failed'}
                </div>
                <div className="mt-0.5">{testResult.message}</div>
              </div>
            </div>
          )}

          {!testResult && config?.lastTestStatus === 'FAILED' && config.lastTestMessage && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{config.lastTestMessage}</span>
            </div>
          )}

          {notice && (
            <div
              className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs ${
                notice.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-700'
              }`}
            >
              {notice.type === 'success' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              )}
              <span>{notice.text}</span>
            </div>
          )}

          {/* Action bar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 pt-3">
            <div>
              {config?.isConfigured && !confirmDisconnect && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmDisconnect(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Disconnect</span>
                </button>
              )}

              {config?.isConfigured && confirmDisconnect && (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-rose-700">
                    Remove credentials?
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => disconnectMutation.mutate()}
                    className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                  >
                    {disconnectMutation.isPending ? 'Removing...' : 'Confirm'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmDisconnect(false)}
                    className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => testMutation.mutate()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                {testMutation.isPending ? (
                  <>
                    <AppLoader inline size="xs" />
                    <span>Testing...</span>
                  </>
                ) : (
                  <>
                    <PlugZap className="h-3.5 w-3.5 text-teal-700" />
                    <span>Test Connection</span>
                  </>
                )}
              </button>

              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-teal-800 disabled:opacity-50"
              >
                {saveMutation.isPending ? (
                  <>
                    <AppLoader inline size="xs" className="text-white [&_svg]:text-white" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <Save className="h-3.5 w-3.5" />
                    <span>Save Configuration</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Next-step readiness footer */}
      <div className="flex items-center gap-2 border-t border-slate-100 bg-slate-50/70 px-4 py-2.5 text-[11px] text-slate-500 sm:px-5">
        <FileCheck2 className="h-3.5 w-3.5 shrink-0 text-teal-700" />
        <span>
          Once Cloudinary is connected, uploaded business licenses and compliance documents will be stored in this pharmacy&apos;s configured folder for expiry monitoring.
        </span>
      </div>
    </div>
  );
}
