import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  Copy,
  Lock,
  QrCode,
  RefreshCw,
  Search,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import type {
  CargoType,
  OrderStatus,
  RoadVehicleType,
  ServiceSpeed,
} from '../../types/domain';
import { PublicLayout } from '../../layouts/PublicLayout';
import { useOmniLogiXStore } from '../../store/OmniLogiXContext';
import {
  formatDateTimeVi,
  formatVnd,
  maskAddress,
  maskName,
  maskPhone,
  maskPublicText,
  matchesPhoneLast4,
} from '../../utils/format';
import { CARGO_LABELS, SPEED_LABELS } from '../../domain/pricing';
import {
  computeLiveTrackingTelemetry,
  computeOrderArrivalAssessment,
  formatLiveClockVi,
  formatRelativeSyncVi,
} from '../../domain/trackingTelemetry';
import { OrderStatusBadge, ToneBadge } from '../../components/ui/StatusBadge';
import { buildVietnamCorridorPolyline } from '../../data/vietnamMapGeo';
import { VietnamCorridorMap } from '../../components/maps/VietnamCorridorMap';
import { useRealRoadPolyline } from '../../hooks/useRealRoadRoutes';
import { useCaptchaChallenge } from '../../hooks/useCaptchaChallenge';
import { CaptchaChallengeBox } from '../../components/ui/CaptchaChallengeBox';
import { FieldError } from '../../components/ui/FieldError';
import { RequiredMark } from '../../components/ui/FormLabel';
import {
  errorInputClass,
  trackingVerifySchema,
  type TrackingVerifyFormValues,
} from '../../validation/schemas';
import {
  ApiRequestError,
  backendApi,
  getAuthToken,
  type PublicTrackingResponseDto,
} from '../../services/apiClient';

export function WaybillTrackingPage() {
  const { waybillCode } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { state, currentUser } = useOmniLogiXStore();

  const initialWaybill = (waybillCode ?? '').trim().toUpperCase();
  const initialPhoneLast4 = (searchParams.get('phoneLast4') ?? '')
    .replace(/\D/g, '')
    .slice(0, 4);

  const {
    isTest,
    captchaId,
    imageSvg,
    captchaLoading,
    captchaLoadError,
    loadCaptcha,
    verifyTestCaptcha,
  } = useCaptchaChallenge();

  const {
    register,
    handleSubmit,
    setValue,
    setFocus,
    watch,
    formState: { errors },
  } = useForm<TrackingVerifyFormValues>({
    resolver: zodResolver(trackingVerifySchema),
    mode: 'onBlur',
    defaultValues: {
      waybillCode: initialWaybill,
      phoneLast4: initialPhoneLast4,
      captchaCode: '',
    },
  });

  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [verifiedTokens, setVerifiedTokens] = useState<Record<string, string>>({});
  const [testVerifiedCode, setTestVerifiedCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [lastSyncedMs, setLastSyncedMs] = useState(() => Date.now());
  const [syncSource, setSyncSource] = useState<'BACKEND' | 'LOCAL'>('LOCAL');
  const [isSyncingRemote, setIsSyncingRemote] = useState(false);
  const [remotePayload, setRemotePayload] = useState<PublicTrackingResponseDto | null>(null);
  const backendMissingCodeRef = useRef<string | null>(null);

  useEffect(() => {
    void loadCaptcha();
  }, [loadCaptcha]);

  useEffect(() => {
    setValue('waybillCode', (waybillCode ?? '').trim().toUpperCase());
    setVerifyError(null);
  }, [waybillCode, setValue]);

  const queriedCode = (waybillCode ?? '').trim().toUpperCase();

  const localOrder = useMemo(() => {
    if (!queriedCode) return undefined;
    return state.orders.find((o) => o.waybillCode.toUpperCase() === queriedCode);
  }, [queriedCode, state.orders]);

  const activeTrackingToken = useMemo(() => {
    if (!queriedCode) return '';
    if (verifiedTokens[queriedCode]) return verifiedTokens[queriedCode];
    try {
      return window.sessionStorage.getItem(`sfd_track_token_${queriedCode}`) ?? '';
    } catch {
      return '';
    }
  }, [queriedCode, verifiedTokens]);

  const hasAuthToken = Boolean(getAuthToken());
  const canAutoUnlockAsUser = Boolean(
    currentUser &&
      hasAuthToken &&
      (currentUser.role === 'ADMIN' ||
        currentUser.role === 'OPERATIONS_STAFF' ||
        (currentUser.role === 'CUSTOMER' &&
          (!localOrder || localOrder.customerId === currentUser.id))),
  );

  const canAttemptAutoFetch = Boolean(
    queriedCode && (activeTrackingToken || canAutoUnlockAsUser),
  );

  const syncFromBackend = useCallback(
    async (manual = false) => {
      if (isTest || !queriedCode || !canAttemptAutoFetch) return;
      if (!manual && backendMissingCodeRef.current === queriedCode) return;
      if (manual) setIsSyncingRemote(true);
      try {
        const res = await backendApi.trackWaybill(queriedCode, activeTrackingToken || null);
        backendMissingCodeRef.current = null;
        setRemotePayload(res);
        setSyncSource('BACKEND');
        setLastSyncedMs(Date.now());
      } catch (err) {
        if (err instanceof ApiRequestError && err.status === 403) {
          try {
            window.sessionStorage.removeItem(`sfd_track_token_${queriedCode}`);
          } catch {
            // ignore
          }
          setVerifiedTokens((prev) => {
            if (!prev[queriedCode]) return prev;
            const next = { ...prev };
            delete next[queriedCode];
            return next;
          });
          setRemotePayload(null);
        }
        backendMissingCodeRef.current = queriedCode;
        setSyncSource('LOCAL');
        if (manual) setLastSyncedMs(Date.now());
      } finally {
        if (manual) setIsSyncingRemote(false);
      }
    },
    [isTest, queriedCode, canAttemptAutoFetch, activeTrackingToken],
  );

  // Real-time 1s wall clock & SLA status progression ticker
  useEffect(() => {
    if (isTest) return;
    const tickTimer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(tickTimer);
  }, [isTest]);

  // Poll live backend tracking endpoint every 8s when unlocked outside Vitest
  useEffect(() => {
    if (isTest || !canAttemptAutoFetch) return;
    void syncFromBackend(false);
    const pollTimer = window.setInterval(() => {
      void syncFromBackend(false);
    }, 8000);
    return () => window.clearInterval(pollTimer);
  }, [isTest, canAttemptAutoFetch, syncFromBackend]);

  const matchingRemote =
    remotePayload && remotePayload.waybillCode.toUpperCase() === queriedCode
      ? remotePayload
      : null;

  const isPrivilegedLocalUser = Boolean(
    currentUser &&
      localOrder &&
      (currentUser.role === 'ADMIN' ||
        currentUser.role === 'OPERATIONS_STAFF' ||
        (currentUser.role === 'CUSTOMER' && localOrder.customerId === currentUser.id)),
  );

  const isUnlocked = Boolean(
    queriedCode &&
      (matchingRemote ||
        (isTest && (testVerifiedCode === queriedCode || isPrivilegedLocalUser))),
  );

  const activeOrder = useMemo(() => {
    const base = localOrder ?? state.orders[0];
    if (!matchingRemote) return base;
    return {
      ...base,
      waybillCode: matchingRemote.waybillCode,
      status: matchingRemote.status as OrderStatus,
      originProvinceId: matchingRemote.originProvinceId ?? base.originProvinceId,
      destProvinceId: matchingRemote.destProvinceId ?? base.destProvinceId,
      senderName: matchingRemote.senderName,
      senderPhone: matchingRemote.senderPhone,
      senderAddress: matchingRemote.senderAddress ?? base.senderAddress,
      receiverName: matchingRemote.receiverName,
      receiverPhone: matchingRemote.receiverPhone,
      receiverAddress: matchingRemote.receiverAddress ?? base.receiverAddress,
      cargoType: (matchingRemote.cargoType as CargoType) ?? base.cargoType,
      serviceSpeed: (matchingRemote.serviceSpeed as ServiceSpeed) ?? base.serviceSpeed,
      vehicleType: (matchingRemote.vehicleType as RoadVehicleType) ?? base.vehicleType,
      standardDistanceKm: matchingRemote.standardDistanceKm ?? base.standardDistanceKm,
      chargeableWeightKg: matchingRemote.chargeableWeightKg ?? base.chargeableWeightKg,
      codAmount:
        matchingRemote.financialsRedacted || matchingRemote.codAmount == null
          ? 0
          : matchingRemote.codAmount,
      totalShippingFee:
        matchingRemote.financialsRedacted || matchingRemote.totalShippingFee == null
          ? 0
          : matchingRemote.totalShippingFee,
      etaLabel: matchingRemote.etaLabel,
      createdAt: matchingRemote.createdAt ?? base.createdAt,
      estimatedDeliveryAt: matchingRemote.estimatedDeliveryAt ?? base.estimatedDeliveryAt,
      updatedAt: matchingRemote.updatedAt ?? base.updatedAt,
    };
  }, [localOrder, state.orders, matchingRemote]);

  const canSeeConfidential = Boolean(
    currentUser &&
      !matchingRemote?.financialsRedacted &&
      (currentUser.role === 'ADMIN' ||
        currentUser.role === 'OPERATIONS_STAFF' ||
        (currentUser.role === 'CUSTOMER' && activeOrder.customerId === currentUser.id)),
  );

  const originProv =
    state.provinces.find((p) => p.id === activeOrder.originProvinceId) ??
    state.provinces[0];
  const destProv =
    state.provinces.find((p) => p.id === activeOrder.destProvinceId) ??
    state.provinces[1];

  const legs = useMemo(() => {
    if (matchingRemote?.legs?.length) {
      return matchingRemote.legs.map((l) => ({
        id: l.id,
        orderId: l.orderId,
        waybillCode: l.waybillCode,
        legSequence: l.legSequence,
        legType: l.legType,
        fromProvinceId: l.fromProvinceId,
        toProvinceId: l.toProvinceId,
        fromLabel: l.fromLabel,
        toLabel: l.toLabel,
        district: l.district ?? undefined,
        status: l.status,
        selectedRouteName: l.selectedRouteName ?? undefined,
        selectedDistanceKm: l.selectedDistanceKm ?? undefined,
        selectedEtaMinutes: l.selectedEtaMinutes ?? undefined,
        selectedPolyline: state.shipmentLegs.find((x) => x.id === l.id)?.selectedPolyline,
        podImageUrl: state.shipmentLegs.find((x) => x.id === l.id)?.podImageUrl,
        podLat: state.shipmentLegs.find((x) => x.id === l.id)?.podLat,
        podLng: state.shipmentLegs.find((x) => x.id === l.id)?.podLng,
      }));
    }
    return state.shipmentLegs.filter((l) => l.orderId === activeOrder.id);
  }, [matchingRemote, state.shipmentLegs, activeOrder.id]);

  const driverChosenLeg =
    legs.find((l) => l.selectedPolyline?.length) ??
    legs.find((l) => l.selectedRouteName);
  const epodLeg = legs.find((l) => l.podImageUrl);

  const isLocalOrder = originProv.id === destProv.id;
  const poly = driverChosenLeg?.selectedPolyline;
  const rawOriginLng =
    poly && poly.length >= 2 ? poly[0][0] : originProv.centerLng;
  const rawOriginLat =
    poly && poly.length >= 2 ? poly[0][1] : originProv.centerLat;
  const rawDestLng =
    poly && poly.length >= 2
      ? poly[poly.length - 1][0]
      : isLocalOrder
        ? activeOrder.receiverLng
        : destProv.centerLng;
  const rawDestLat =
    poly && poly.length >= 2
      ? poly[poly.length - 1][1]
      : isLocalOrder
        ? activeOrder.receiverLat
        : destProv.centerLat;

  const mapOriginPoint = useMemo<[number, number]>(
    () => [rawOriginLng, rawOriginLat],
    [rawOriginLng, rawOriginLat],
  );
  const mapDestPoint = useMemo<[number, number]>(
    () => [rawDestLng, rawDestLat],
    [rawDestLng, rawDestLat],
  );

  const mapOriginName = isLocalOrder
    ? (driverChosenLeg?.fromLabel.split('—')[0].trim() || `Điểm gửi (${originProv.name})`)
    : originProv.name;
  const mapDestName = isLocalOrder
    ? (driverChosenLeg?.district || activeOrder.receiverAddress.split(',').slice(-2, -1)[0]?.trim() || destProv.name)
    : destProv.name;

  const baseCorridorPolyline = useMemo(() => {
    if (poly && poly.length >= 2) return poly;
    if (isLocalOrder) {
      return [mapOriginPoint, mapDestPoint];
    }
    return buildVietnamCorridorPolyline(mapOriginPoint, mapDestPoint, 'CT01');
  }, [poly, isLocalOrder, mapOriginPoint, mapDestPoint]);

  const activeCorridorPolyline = useRealRoadPolyline(
    mapOriginPoint,
    mapDestPoint,
    baseCorridorPolyline,
    'CT01',
  );

  const liveTelemetry = useMemo(
    () => computeLiveTrackingTelemetry(activeOrder, activeCorridorPolyline, nowMs),
    [activeOrder, activeCorridorPolyline, nowMs],
  );

  const arrivalAssessment = useMemo(
    () => computeOrderArrivalAssessment(activeOrder, nowMs),
    [activeOrder, nowMs],
  );

  const histories = useMemo(() => {
    const baseList =
      matchingRemote?.histories?.length
        ? matchingRemote.histories
        : state.statusHistories.filter((h) => h.orderId === activeOrder.id);

    const list = [...baseList].sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
    if (list.length > 0) return list;
    return [
      {
        id: `synth-${activeOrder.id}`,
        orderId: activeOrder.id,
        status: activeOrder.status,
        title: `Trạng thái hiện tại: ${activeOrder.status}`,
        description: `${originProv.name} → ${destProv.name} • ${activeOrder.etaLabel}`,
        actorName: 'Hệ thống Super Fast Delivery',
        location: destProv.name,
        createdAt: activeOrder.updatedAt || activeOrder.createdAt,
      },
    ];
  }, [matchingRemote, state.statusHistories, activeOrder, originProv.name, destProv.name]);

  const onVerifySubmit = handleSubmit(
    async (values) => {
      const cleanCode = values.waybillCode.trim().toUpperCase();
      const last4 = values.phoneLast4.trim();
      const codeInput = values.captchaCode.trim().toUpperCase();
      setVerifyError(null);
      setIsVerifying(true);

      try {
        if (isTest) {
          if (!verifyTestCaptcha(codeInput)) {
            setVerifyError('Mã CAPTCHA không chính xác. Vui lòng thử lại.');
            setValue('captchaCode', '');
            void loadCaptcha();
            return;
          }
          const matchedOrder = state.orders.find(
            (o) =>
              o.waybillCode.toUpperCase() === cleanCode &&
              matchesPhoneLast4(last4, o.senderPhone, o.receiverPhone),
          );
          if (!matchedOrder) {
            setVerifyError(
              'Mã vận đơn hoặc 4 số cuối SĐT người gửi/nhận không khớp.',
            );
            setValue('captchaCode', '');
            void loadCaptcha();
            return;
          }
          setTestVerifiedCode(cleanCode);
          setValue('captchaCode', '');
          if (cleanCode !== queriedCode) {
            navigate(`/tra-cuu/${encodeURIComponent(cleanCode)}?phoneLast4=${encodeURIComponent(last4)}`);
          }
          return;
        }

        const res = await backendApi.verifyTracking({
          waybillCode: cleanCode,
          phoneLast4: last4,
          captchaId,
          captchaCode: codeInput,
        });
        try {
          window.sessionStorage.setItem(
            `sfd_track_token_${res.waybillCode}`,
            res.trackingToken,
          );
        } catch {
          // ignore storage limits
        }
        setVerifiedTokens((prev) => ({
          ...prev,
          [res.waybillCode]: res.trackingToken,
        }));
        setRemotePayload(res.tracking);
        setSyncSource('BACKEND');
        setLastSyncedMs(Date.now());
        setValue('captchaCode', '');
        void loadCaptcha();
        if (res.waybillCode !== queriedCode) {
          navigate(`/tra-cuu/${encodeURIComponent(res.waybillCode)}`);
        }
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Không thể xác thực tra cứu. Vui lòng thử lại.';
        setVerifyError(msg);
        setValue('captchaCode', '');
        void loadCaptcha();
      } finally {
        setIsVerifying(false);
      }
    },
    (formErrs) => {
      if (formErrs.waybillCode) setFocus('waybillCode');
      else if (formErrs.phoneLast4) setFocus('phoneLast4');
      else if (formErrs.captchaCode) setFocus('captchaCode');
    },
  );

  return (
    <PublicLayout>
      {/* Top Security Tracking Form Strip */}
      <div className="border-b border-[#DBEAFE] bg-[#EFF6FF] px-6 py-5 dark:border-slate-800 dark:bg-slate-900/70">
        <div className="mx-auto max-w-[1320px] space-y-4">
          <form
            noValidate
            onSubmit={onVerifySubmit}
            className="grid grid-cols-1 gap-3 rounded-2xl border border-[#CBD5E1] bg-white p-4 shadow-xs lg:grid-cols-12 lg:items-start dark:border-slate-700 dark:bg-slate-900"
          >
            <div className="lg:col-span-4">
              <label
                htmlFor="tracking-search-input"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Mã vận đơn
                <RequiredMark />
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-[#64748B]" />
                <input
                  id="tracking-search-input"
                  type="text"
                  {...register('waybillCode')}
                  placeholder="Nhập mã vận đơn để tra cứu..."
                  aria-invalid={Boolean(errors.waybillCode)}
                  className={`h-[50px] w-full rounded-xl border pr-3 pl-10 text-sm font-semibold uppercase focus:outline-hidden ${
                    errors.waybillCode
                      ? errorInputClass
                      : 'border-[#CBD5E1] bg-white text-[#0F172A] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100'
                  }`}
                />
              </div>
              <FieldError message={errors.waybillCode?.message} />
            </div>

            <div className="lg:col-span-3">
              <label
                htmlFor="tracking-phone-last4"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                4 số cuối SĐT (Người gửi hoặc Nhận)
                <RequiredMark />
              </label>
              <input
                id="tracking-phone-last4"
                type="text"
                inputMode="numeric"
                maxLength={4}
                {...register('phoneLast4')}
                placeholder="Nhập 4 số cuối..."
                aria-invalid={Boolean(errors.phoneLast4)}
                className={`h-[50px] w-full rounded-xl border px-3 text-sm font-bold tracking-[0.22em] focus:outline-hidden ${
                  errors.phoneLast4
                    ? errorInputClass
                    : 'border-[#CBD5E1] bg-white text-[#0F172A] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100'
                }`}
              />
              <FieldError message={errors.phoneLast4?.message} />
            </div>

            <div className="lg:col-span-3">
              <CaptchaChallengeBox
                imageSvg={imageSvg}
                captchaCode={watch('captchaCode')}
                onCaptchaCodeChange={(v) => setValue('captchaCode', v, { shouldValidate: true })}
                onRefresh={() => void loadCaptcha()}
                loading={captchaLoading}
                error={errors.captchaCode?.message ?? captchaLoadError}
                compact
              />
            </div>

            <div className="flex flex-col gap-2 pt-5 lg:col-span-2">
              <button
                type="submit"
                disabled={isVerifying}
                className="inline-flex h-[50px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#F97316] px-4 text-sm font-bold text-white transition-colors hover:bg-[#EA580C] disabled:opacity-60"
              >
                <ShieldCheck className="h-4 w-4" />
                {isVerifying ? 'Đang xác thực...' : 'Tra cứu'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setValue('waybillCode', 'SFD-2612-88412');
                  setFocus('phoneLast4');
                }}
                className="inline-flex h-8 w-full items-center justify-center gap-1 rounded-lg border border-[#CBD5E1] bg-slate-50 px-2 text-[11px] font-semibold text-[#334155] hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <QrCode className="h-3.5 w-3.5 text-[#0F4C81] dark:text-sky-400" />
                Điền nhanh mã mẫu
              </button>
            </div>
          </form>

          {verifyError && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-[#DC2626] dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
            >
              {verifyError}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[#475569] dark:text-slate-400">Mã vận đơn gợi ý:</span>
              {[
                { code: 'SFD-2612-88412', hint: 'Đơn dài đang chạy' },
                { code: 'SFD-2612-90124', hint: 'Đơn ngắn hôm nay' },
                { code: 'SFD-2612-88390', hint: 'Đơn dài đã đến' },
                { code: 'SFD-2612-89001', hint: 'Đơn ngắn đã đến' },
                { code: 'SFD-2612-85210', hint: 'Giao thất bại' },
              ].map(({ code, hint }) => (
                <button
                  key={code}
                  type="button"
                  title={hint}
                  onClick={() => {
                    setValue('waybillCode', code);
                    setVerifyError(null);
                    navigate(`/tra-cuu/${code}`);
                  }}
                  className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-semibold ${
                    queriedCode === code
                      ? 'bg-[#0F4C81] text-white'
                      : 'bg-white text-[#0F4C81] hover:bg-slate-100 dark:bg-slate-800 dark:text-sky-300'
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>
            <span className="text-[11px] text-[#64748B] dark:text-slate-400">
              Bảo mật 2 lớp: Xác thực 4 số cuối SĐT + CAPTCHA trước khi hiển thị hành trình
            </span>
          </div>
        </div>
      </div>

      <main className="mx-auto max-w-[1320px] space-y-5 px-6 py-5">
        {!isUnlocked ? (
          <section
            data-testid="tracking-security-gate"
            className="mx-auto max-w-2xl rounded-2xl border border-[#CBD5E1] bg-white p-8 text-center shadow-xs dark:border-slate-700 dark:bg-slate-900"
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#0F4C81] dark:bg-slate-800 dark:text-sky-400">
              <Lock className="h-7 w-7" />
            </div>
            <h1 className="mt-4 text-xl font-extrabold text-[#0F172A] dark:text-slate-100">
              {queriedCode
                ? `Xác thực tra cứu vận đơn ${queriedCode}`
                : 'Tra cứu hành trình vận đơn an toàn'}
            </h1>
            <p className="mt-2 text-sm text-[#475569] dark:text-slate-400">
              Để bảo vệ thông tin riêng tư của người gửi và người nhận, hệ thống ẩn toàn bộ hành
              trình, tên, địa chỉ và chi phí cho đến khi bạn xác thực đúng{' '}
              <strong>4 số cuối SĐT (người gửi hoặc người nhận)</strong> kèm{' '}
              <strong>mã CAPTCHA</strong> ở biểu mẫu phía trên.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3 text-xs text-[#64748B] dark:text-slate-400">
              <span className="rounded-full bg-slate-100 px-3 py-1 font-medium dark:bg-slate-800">
                Ẩn thông tin COD &amp; Cước khi tra cứu công khai
              </span>
              <span className="rounded-full bg-slate-100 px-3 py-1 font-medium dark:bg-slate-800">
                Tự động che tên, SĐT &amp; biển số tài xế
              </span>
            </div>
          </section>
        ) : (
          <>
        {/* Status Summary Header Card */}
        <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-extrabold text-[#0F4C81]">
                Mã vận đơn: {activeOrder.waybillCode}
              </h1>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(activeOrder.waybillCode);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                aria-label="Sao chép mã vận đơn"
                className="rounded-lg border border-[#E2E8F0] p-1.5 text-[#64748B] hover:bg-slate-50"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
              {copied && <span className="text-xs font-semibold text-emerald-700">Đã chép!</span>}
              <OrderStatusBadge status={activeOrder.status} />
              <ToneBadge tone="slate">{SPEED_LABELS[activeOrder.serviceSpeed]}</ToneBadge>
              <ToneBadge tone={arrivalAssessment.routeTier === 'SHORT' ? 'navy' : 'orange'}>
                {arrivalAssessment.routeTierLabel} • {arrivalAssessment.slaDurationLabel}
              </ToneBadge>
            </div>
            <div className="text-right text-xs">
              <div
                data-testid="tracking-arrival-summary"
                className={`font-bold ${
                  arrivalAssessment.arrived
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : arrivalAssessment.isException
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-[#0F4C81] dark:text-sky-300'
                }`}
              >
                {arrivalAssessment.arrived
                  ? `Đã đến • ${arrivalAssessment.remainingLabel.replace('Đã đến lúc ', '')}`
                  : `Dự kiến giao (ETA): ${arrivalAssessment.estimatedDeliveryFormatted}`}
              </div>
              <div className="text-[#64748B]">
                {canSeeConfidential ? (
                  <>
                    Cước đã chốt: <strong className="text-[#0F172A]">{formatVnd(activeOrder.totalShippingFee)}</strong>
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1 font-semibold text-[#64748B]">
                    <Lock className="h-3 w-3 text-[#F97316]" />
                    Cước phí: Đã ẩn để bảo mật
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Arrival Status Strip — directly answers "Hàng đã đến hay chưa?" */}
          <div
            className={`mt-4 rounded-xl border p-4 text-xs ${
              arrivalAssessment.arrived
                ? 'border-emerald-200 bg-emerald-50/75 dark:border-emerald-800/70 dark:bg-emerald-950/45'
                : arrivalAssessment.arrivedAtDestHub
                  ? 'border-[#BFDBFE] bg-[#EFF6FF] dark:border-sky-800/70 dark:bg-sky-950/45'
                  : arrivalAssessment.isException
                    ? 'border-red-200 bg-red-50/75 dark:border-red-800/70 dark:bg-red-950/40'
                    : 'border-[#FDBA74] bg-[#FFF7ED] dark:border-orange-800/70 dark:bg-orange-950/35'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-extrabold text-[#0F172A] dark:text-slate-100">
                {arrivalAssessment.arrived ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <CalendarClock className="h-4 w-4 text-[#0F4C81] dark:text-sky-400" />
                )}
                <span>{arrivalAssessment.headline}</span>
              </div>
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#334155] tabular-nums dark:text-slate-300">
                <Clock className="h-3.5 w-3.5" />
                {arrivalAssessment.remainingLabel} • Tiến độ lịch trình: {arrivalAssessment.progressPct}%
              </span>
            </div>
            <p className="mt-1.5 text-[#334155] dark:text-slate-300">{arrivalAssessment.subDetail}</p>
            <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-white/80 dark:bg-slate-800">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  arrivalAssessment.arrived
                    ? 'bg-emerald-600'
                    : arrivalAssessment.isException
                      ? 'bg-red-500'
                      : 'bg-[#0F4C81] dark:bg-sky-500'
                }`}
                style={{ width: `${arrivalAssessment.progressPct}%` }}
              />
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#475569] tabular-nums dark:text-slate-400">
              <span>
                Khởi tạo: <strong>{arrivalAssessment.createdAtFormatted}</strong> ({arrivalAssessment.elapsedLabel})
              </span>
              <span>
                Ngày dự kiến đến: <strong>{arrivalAssessment.estimatedDeliveryFormatted}</strong>
              </span>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 border-t border-[#F1F5F9] pt-4 text-xs md:grid-cols-4">
            <div>
              <div className="text-[#64748B]">Tuyến Mốc Tỉnh</div>
              <div className="mt-1 font-bold text-[#0F172A]">
                {originProv.name} → {destProv.name}
              </div>
              <div className="text-[#475569]">
                {activeOrder.standardDistanceKm} km chuẩn
              </div>
            </div>
            <div>
              <div className="text-[#64748B]">Người gửi</div>
              <div className="mt-1 font-bold text-[#0F172A]">
                {canSeeConfidential ? activeOrder.senderName : maskName(activeOrder.senderName)} •{' '}
                {canSeeConfidential
                  ? activeOrder.senderPhone
                  : maskPhone(activeOrder.senderPhone)}
              </div>
              <div className="text-[#475569]">
                {canSeeConfidential
                  ? activeOrder.senderAddress
                  : maskAddress(activeOrder.senderAddress)}
              </div>
            </div>
            <div>
              <div className="flex items-center gap-1 text-[#64748B]">
                Người nhận {!canSeeConfidential && <Lock className="h-3 w-3 text-[#F97316]" />}
              </div>
              <div className="mt-1 font-bold text-[#0F172A]">
                {canSeeConfidential ? activeOrder.receiverName : maskName(activeOrder.receiverName)} •{' '}
                {canSeeConfidential
                  ? activeOrder.receiverPhone
                  : maskPhone(activeOrder.receiverPhone)}
              </div>
              <div className="text-[#475569]">
                {canSeeConfidential
                  ? activeOrder.receiverAddress
                  : maskAddress(activeOrder.receiverAddress)}
              </div>
            </div>
            <div>
              <div className="text-[#64748B]">Thông số kiện hàng</div>
              <div className="mt-1 font-bold text-[#0F172A]">
                {activeOrder.chargeableWeightKg} kg • {CARGO_LABELS[activeOrder.cargoType]}
              </div>
              <div className="font-semibold text-[#C2410C]">
                {canSeeConfidential
                  ? `Thu hộ COD: ${formatVnd(activeOrder.codAmount)}`
                  : 'COD & Giá trị đơn: Đã ẩn bảo mật'}
              </div>
            </div>
          </div>
        </section>

        {/* Two-column Map + Timeline */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="flex flex-col rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs lg:col-span-7">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#0F172A]">
                Bản đồ tuyến đường bộ thực tế
              </h2>
              <ToneBadge tone="orange">
                <Truck className="h-3.5 w-3.5" />
                Tuyến tài xế tự chọn:{' '}
                {driverChosenLeg?.selectedRouteName ??
                  (arrivalAssessment.arrived
                    ? 'Hoàn tất giao toàn trình'
                    : activeOrder.status === 'DELIVERY_FAILED'
                      ? 'Tuyến giao chặng cuối'
                      : 'Đang chờ tài xế nhận tuyến')}
              </ToneBadge>
            </div>

            <VietnamCorridorMap
              originName={mapOriginName}
              destName={mapDestName}
              originPoint={mapOriginPoint}
              destPoint={mapDestPoint}
              activePolyline={activeCorridorPolyline}
              truckMarker={
                liveTelemetry && !arrivalAssessment.arrived
                  ? {
                      point: liveTelemetry.point,
                      label:
                        activeOrder.status === 'LINEHAUL_IN_TRANSIT'
                          ? `CT01 • ${arrivalAssessment.progressPct}% lịch trình`
                          : activeOrder.status === 'OUT_FOR_DELIVERY'
                            ? `Đang giao (${driverChosenLeg?.district || destProv.name}) • ${arrivalAssessment.progressPct}%`
                            : activeOrder.status === 'RETURNING'
                              ? `Đang hoàn hàng`
                              : `${arrivalAssessment.routeTierLabel} • ${arrivalAssessment.progressPct}%`,
                    }
                  : null
              }
              heightClass="h-[340px]"
            />

            {/* 3-Leg Horizontal Stepper */}
            <div className="mt-4 grid grid-cols-1 gap-2.5 md:grid-cols-3">
              {(legs.length > 0
                ? legs
                : [
                    {
                      id: `d-${activeOrder.id}`,
                      legSequence: 1,
                      legType: isLocalOrder ? ('LAST_MILE' as const) : ('INTER_PROVINCE' as const),
                      status:
                        activeOrder.status === 'DELIVERED'
                          ? ('COMPLETED' as const)
                          : activeOrder.status === 'DELIVERY_FAILED'
                            ? ('FAILED' as const)
                            : ('PENDING' as const),
                      fromLabel: originProv.name,
                      toLabel: destProv.name,
                    },
                  ]
              ).map((leg, i) => {
                const done = leg.status === 'COMPLETED';
                const failed = leg.status === 'FAILED';
                const running = leg.status === 'IN_PROGRESS';
                return (
                  <div
                    key={leg.id}
                    className={`rounded-xl border p-3 text-xs ${
                      done
                        ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-800/70 dark:bg-emerald-950/45'
                        : failed
                          ? 'border-red-200 bg-red-50/75 dark:border-red-800/70 dark:bg-red-950/40'
                          : running
                            ? 'border-[#FDBA74] bg-[#FFF7ED] dark:border-orange-700/60 dark:bg-orange-950/35'
                            : 'border-[#E2E8F0] bg-[#F8FAFC] dark:border-slate-700 dark:bg-slate-800/70'
                    }`}
                  >
                    <div className="font-bold text-[#0F172A]">
                      Chặng {i + 1}:{' '}
                      {leg.legType === 'FIRST_MILE'
                        ? 'Lấy hàng'
                        : leg.legType === 'INTER_PROVINCE'
                          ? 'Liên tỉnh'
                          : 'Giao chặng cuối'}
                    </div>
                    <div className="mt-1 truncate text-[#475569]">
                      {leg.fromLabel} → {leg.toLabel}
                    </div>
                    <div className="mt-1 font-semibold text-[#0F4C81]">
                      {done
                        ? 'Hoàn tất ✓'
                        : failed
                          ? 'Giao thất bại — Chờ hẹn lại'
                          : running
                            ? leg.selectedRouteName || 'Đang chạy'
                            : 'Chờ điều phối'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right 42% Timeline */}
          <div className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs lg:col-span-5">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-[#0F172A]">
                  Chi tiết lịch sử hành trình
                </h2>
                <div className="flex items-center gap-2">
                  <span
                    data-testid="tracking-live-badge"
                    className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300"
                  >
                    <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                    LIVE • {syncSource === 'BACKEND' ? 'Máy chủ Redis' : 'Thời gian thực'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void syncFromBackend(true)}
                    disabled={isSyncingRemote}
                    aria-label="Làm mới trạng thái vận đơn"
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-semibold text-[#334155] hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <RefreshCw className={`h-3 w-3 ${isSyncingRemote ? 'animate-spin' : ''}`} />
                    Làm mới
                  </button>
                </div>
              </div>
              <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B] tabular-nums dark:text-slate-400">
                <span>Giờ hệ thống: {formatLiveClockVi(nowMs)}</span>
                <span>{formatRelativeSyncVi(lastSyncedMs, nowMs)}</span>
              </div>

              <div className="mt-4 space-y-3">
                {histories.map((h, idx) => (
                  <div
                    key={h.id}
                    className={`rounded-xl border p-3 text-xs ${
                      idx === 0
                        ? 'border-[#FDBA74] bg-[#FFF7ED]'
                        : 'border-[#E2E8F0] bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex items-center justify-between font-bold text-[#0F172A]">
                      <span className="inline-flex items-center gap-1.5">
                        {idx === 0 ? (
                          <span className="h-2.5 w-2.5 rounded-full bg-[#F97316]" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        )}
                        {h.title}
                      </span>
                      <span className="font-normal text-[#64748B] tabular-nums">
                        {formatDateTimeVi(h.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 text-[#475569]">
                      {canSeeConfidential ? h.description : maskPublicText(h.description)}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
              {canSeeConfidential && epodLeg?.podImageUrl ? (
                <div className="flex items-center gap-3">
                  <img
                    src={epodLeg.podImageUrl}
                    alt="Chứng từ giao hàng e-POD"
                    className="h-14 w-20 rounded-lg border border-[#CBD5E1] object-cover"
                  />
                  <div>
                    <div className="font-bold text-emerald-700">
                      Chứng từ e-POD đã xác thực
                    </div>
                    <div className="text-[#475569]">
                      GPS: {epodLeg.podLat?.toFixed(4)}, {epodLeg.podLng?.toFixed(4)}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#475569]">
                    Bạn là chủ đơn hàng? Đăng nhập để xem ảnh chứng từ e-POD, cước phí và COD đầy đủ.
                  </span>
                  {!currentUser && (
                    <Link
                      to="/login"
                      className="shrink-0 font-bold text-[#0F4C81] hover:underline"
                    >
                      Đăng nhập →
                    </Link>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>
          </>
        )}
      </main>
    </PublicLayout>
  );
}
