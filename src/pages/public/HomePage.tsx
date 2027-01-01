import { memo, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
  Clock,
  LocateFixed,
  Lock,
  MapPin,
  Navigation,
  PackageSearch,
  Phone,
  QrCode,
  Search,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import type { CargoType, Hub, RoadVehicleType, ServiceSpeed } from '../../types/domain';
import { PublicLayout } from '../../layouts/PublicLayout';
import { useOmniLogiXStore } from '../../store/OmniLogiXContext';
import {
  calculatePricingQuote,
  CARGO_LABELS,
  isSpeedAllowedForVehicle,
  isVehicleAllowed,
  MOTORBIKE_MAX_DISTANCE_KM,
  SPEED_LABELS,
  VEHICLE_LABELS,
  ZONE_LABELS,
} from '../../domain/pricing';
import {
  formatDateTimeVi,
  formatVnd,
  maskName,
  maskPhone,
  maskPublicText,
  matchesPhoneLast4,
} from '../../utils/format';
import { VietnamCorridorMap } from '../../components/maps/VietnamCorridorMap';
import { buildVietnamCorridorPolyline } from '../../data/vietnamMapGeo';
import { useRealRoadPolyline } from '../../hooks/useRealRoadRoutes';
import { VietnamHubMap } from '../../components/maps/VietnamHubMap';
import { ProvinceWardSlashInput } from '../../components/shared/ProvinceWardSlashInput';
import { useCaptchaChallenge } from '../../hooks/useCaptchaChallenge';
import { CaptchaChallengeBox } from '../../components/ui/CaptchaChallengeBox';
import { FieldError } from '../../components/ui/FieldError';
import { RequiredMark } from '../../components/ui/FormLabel';
import {
  errorInputClass,
  trackingVerifySchema,
  type TrackingVerifyFormValues,
} from '../../validation/schemas';
import { backendApi, type PublicTrackingResponseDto } from '../../services/apiClient';
import { computeLiveTrackingTelemetry, computeOrderArrivalAssessment } from '../../domain/trackingTelemetry';
import {
  extractDistrictsForProvince,
  filterHubs,
  requestAccurateUserLocation,
  sortHubsByDistance,
} from '../../components/maps/hubFilter';
import { HeroBannerCarousel } from '../../components/shared/HeroBannerCarousel';
import { ToneBadge } from '../../components/ui/StatusBadge';

const VEHICLES: RoadVehicleType[] = [
  'MOTORBIKE',
  'VAN',
  'TRUCK_2T',
  'TRUCK_5T',
  'TRUCK_CONTAINER',
];

const SPEEDS: ServiceSpeed[] = ['EXPRESS', 'FAST', 'STANDARD', 'ECONOMY'];

const EMBED_HUB_PAGE_SIZE = 18;

const EmbeddedHubCard = memo(function EmbeddedHubCard({
  hub,
  active,
  distKm,
  onSelect,
}: {
  hub: Hub;
  active: boolean;
  distKm?: number;
  onSelect: (id: string) => void;
}) {
  return (
    <div
      onClick={() => onSelect(hub.id)}
      className={`cursor-pointer rounded-xl border p-3 transition ${
        active
          ? 'border-[#FDBA74] bg-[#FFF7F3]'
          : 'border-[#E4E4E7] bg-white hover:border-[#CBD5E1]'
      }`}
    >
      <h3 className="line-clamp-2 text-[13.5px] leading-snug font-bold text-[#18181B]">
        {hub.name}
      </h3>
      <div className="mt-1 flex items-start gap-1.5 text-xs text-[#52525B]">
        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#71717A]" />
        <span>{hub.address}</span>
      </div>
      <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[#71717A]">
        <Clock className="h-3 w-3 shrink-0" />
        <span>{hub.workingHours}</span>
      </div>
      <div className="mt-2 flex items-center justify-between border-t border-dashed border-[#E4E4E7] pt-2">
        {typeof distKm === 'number' ? (
          <span className="text-[11px] font-semibold text-[#52525B]">
            Cách {distKm} km
          </span>
        ) : (
          <span />
        )}
        <a
          href={`https://www.google.com/maps/dir/?api=1&destination=${hub.lat},${hub.lng}`}
          target="_blank"
          rel="noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="inline-flex items-center gap-1 text-[11.5px] font-bold text-[#C2410C] hover:underline"
        >
          Chỉ đường
          <Navigation className="h-3 w-3" />
        </a>
      </div>
    </div>
  );
});

export function HomePage() {
  const { state, currentUser } = useOmniLogiXStore();
  const navigate = useNavigate();

  // Active Hero Carousel slides (unlimited, Admin-managed + occasion reusable)
  const activeHeroBanners = useMemo(
    () =>
      [...state.heroBanners]
        .filter((b) => b.active)
        .sort((a, b) => a.displayOrder - b.displayOrder),
    [state.heroBanners],
  );

  // Waybill lookup bar inside hero (starts empty so users type freely)
  const [waybillQuery, setWaybillQuery] = useState('');
  const [phoneLast4Query, setPhoneLast4Query] = useState('');
  const [trackError, setTrackError] = useState<string | null>(null);

  // Quick Lookup section tabs (Image 2: Tìm bưu cục | Ước tính cước phí | Theo dõi hành trình)
  const [lookupTab, setLookupTab] = useState<'HUBS' | 'QUOTE' | 'TRACKING'>('HUBS');
  const [liveNowMs, setLiveNowMs] = useState(() => Date.now());
  const [tabTrackError, setTabTrackError] = useState<string | null>(null);
  const [tabVerifying, setTabVerifying] = useState(false);
  const [verifiedTabRemote, setVerifiedTabRemote] = useState<PublicTrackingResponseDto | null>(null);
  const [verifiedTabTestCode, setVerifiedTabTestCode] = useState<string | null>(null);

  const {
    isTest: isTabTest,
    captchaId: tabCaptchaId,
    imageSvg: tabCaptchaSvg,
    captchaLoading: tabCaptchaLoading,
    captchaLoadError: tabCaptchaError,
    loadCaptcha: loadTabCaptcha,
    verifyTestCaptcha: verifyTabTestCaptcha,
  } = useCaptchaChallenge();

  const tabVerifyForm = useForm<TrackingVerifyFormValues>({
    resolver: zodResolver(trackingVerifySchema),
    mode: 'onBlur',
    defaultValues: { waybillCode: '', phoneLast4: '', captchaCode: '' },
  });

  useEffect(() => {
    if (lookupTab === 'TRACKING' && !tabCaptchaId) {
      void loadTabCaptcha();
    }
  }, [lookupTab, tabCaptchaId, loadTabCaptcha]);

  const homeTrackingUnlocked = Boolean(
    verifiedTabRemote || (isTabTest && verifiedTabTestCode),
  );

  useEffect(() => {
    const mode = (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE;
    if (mode === 'test' || lookupTab !== 'TRACKING' || !homeTrackingUnlocked) return;
    const timer = window.setInterval(() => setLiveNowMs(Date.now()), 1500);
    return () => window.clearInterval(timer);
  }, [lookupTab, homeTrackingUnlocked]);

  // Embedded GHN-style Hub Network state
  const [hubQuery, setHubQuery] = useState('');
  const deferredHubQuery = useDeferredValue(hubQuery);
  const [hubProvinceId, setHubProvinceId] = useState<string>('ALL');
  const [hubDistrict, setHubDistrict] = useState<string>('ALL');
  const [selectedHubId, setSelectedHubId] = useState<string | null>(null);
  const [hubLocation, setHubLocation] = useState<{ lat: number; lng: number } | null>(
    null,
  );
  const [hubGpsStatus, setHubGpsStatus] = useState<string | null>(null);
  const [hubGpsError, setHubGpsError] = useState<boolean>(false);
  const [hubLocating, setHubLocating] = useState(false);
  const [hubWindow, setHubWindow] = useState<{ key: string; limit: number }>({
    key: '',
    limit: EMBED_HUB_PAGE_SIZE,
  });

  // Embedded Road Fee Estimator state
  const [originId, setOriginId] = useState('prov-hn');
  const [destId, setDestId] = useState('prov-dn');
  const [weightKg, setWeightKg] = useState(12.5);
  const [dimText, setDimText] = useState('50 × 40 × 30');
  const [cargoType, setCargoType] = useState<CargoType>('FRAGILE');
  const [vehicleType, setVehicleType] = useState<RoadVehicleType>('TRUCK_2T');
  const [selectedSpeed, setSelectedSpeed] = useState<ServiceSpeed>('FAST');

  const activeHubs = useMemo(
    () => state.hubs.filter((h) => h.active),
    [state.hubs],
  );
  const hubDistricts = useMemo(
    () => extractDistrictsForProvince(state.hubs, hubProvinceId),
    [state.hubs, hubProvinceId],
  );
  const filteredHubs = useMemo(() => {
    const list = filterHubs(
      state.hubs,
      {
        query: deferredHubQuery,
        provinceId: hubProvinceId,
        district: hubDistrict,
      },
      state.provinces,
    );
    if (hubLocation) {
      return sortHubsByDistance(list, hubLocation.lat, hubLocation.lng, 10).map(
        (s) => s.hub,
      );
    }
    return list;
  }, [state.hubs, state.provinces, deferredHubQuery, hubProvinceId, hubDistrict, hubLocation]);

  const hubFilterKey = `${deferredHubQuery}|${hubProvinceId}|${hubDistrict}|${hubLocation?.lat ?? ''}`;
  const visibleHubLimit =
    hubWindow.key === hubFilterKey ? hubWindow.limit : EMBED_HUB_PAGE_SIZE;
  const visibleHubs = useMemo(
    () => filteredHubs.slice(0, visibleHubLimit),
    [filteredHubs, visibleHubLimit],
  );
  const filteredHubIdSet = useMemo(
    () => new Set(filteredHubs.map((h) => h.id)),
    [filteredHubs],
  );
  const distanceLookup = useMemo(() => {
    const m = new Map<string, number>();
    if (!hubLocation) return m;
    for (const item of sortHubsByDistance(
      state.hubs,
      hubLocation.lat,
      hubLocation.lng,
      state.hubs.length,
    )) {
      m.set(item.hub.id, item.distanceKm);
    }
    return m;
  }, [state.hubs, hubLocation]);

  const parsedDims = useMemo(() => {
    const nums = dimText
      .split(/[x×*, ]+/)
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0);
    return {
      l: nums[0] ?? 50,
      w: nums[1] ?? 40,
      h: nums[2] ?? 30,
    };
  }, [dimText]);

  const speedQuotes = useMemo(() => {
    return SPEEDS.map((speed) => ({
      speed,
      quote: calculatePricingQuote(
        {
          originProvinceId: originId,
          destProvinceId: destId,
          lengthCm: parsedDims.l,
          widthCm: parsedDims.w,
          heightCm: parsedDims.h,
          actualWeightKg: weightKg,
          cargoType,
          serviceSpeed: speed,
          vehicleType,
          pricingModel: 'ZONE_WEIGHT',
          customerTier: 'INDIVIDUAL',
          declaredValue: 0,
          codAmount: 0,
        },
        state.provinces,
        state.pricingRules,
        state.surchargeConfigs,
      ),
    }));
  }, [
    originId,
    destId,
    parsedDims,
    weightKg,
    cargoType,
    vehicleType,
    state.provinces,
    state.pricingRules,
    state.surchargeConfigs,
  ]);

  const activeQuote =
    speedQuotes.find((q) => q.speed === selectedSpeed)?.quote ??
    speedQuotes[1].quote;

  const quoteOriginProv = useMemo(
    () => state.provinces.find((p) => p.id === originId) ?? state.provinces[0],
    [state.provinces, originId],
  );
  const quoteDestProv = useMemo(
    () => state.provinces.find((p) => p.id === destId) ?? state.provinces[1],
    [state.provinces, destId],
  );
  const quoteOriginPoint = useMemo<[number, number]>(
    () => [quoteOriginProv.centerLng, quoteOriginProv.centerLat],
    [quoteOriginProv.centerLng, quoteOriginProv.centerLat],
  );
  const quoteDestPoint = useMemo<[number, number]>(
    () => [quoteDestProv.centerLng, quoteDestProv.centerLat],
    [quoteDestProv.centerLng, quoteDestProv.centerLat],
  );

  const trackedOrder = useMemo(() => {
    if (verifiedTabRemote) {
      const base = state.orders[0];
      return {
        ...base,
        waybillCode: verifiedTabRemote.waybillCode,
        status: verifiedTabRemote.status as typeof base.status,
        originProvinceId: verifiedTabRemote.originProvinceId ?? base.originProvinceId,
        destProvinceId: verifiedTabRemote.destProvinceId ?? base.destProvinceId,
        vehicleType: (verifiedTabRemote.vehicleType as RoadVehicleType) ?? base.vehicleType,
        standardDistanceKm: verifiedTabRemote.standardDistanceKm ?? base.standardDistanceKm,
        senderName: verifiedTabRemote.senderName,
        senderPhone: verifiedTabRemote.senderPhone,
        receiverName: verifiedTabRemote.receiverName,
        receiverPhone: verifiedTabRemote.receiverPhone,
        etaLabel: verifiedTabRemote.etaLabel,
        createdAt: verifiedTabRemote.createdAt ?? base.createdAt,
        estimatedDeliveryAt: verifiedTabRemote.estimatedDeliveryAt ?? base.estimatedDeliveryAt,
        updatedAt: verifiedTabRemote.updatedAt ?? base.updatedAt,
      };
    }
    const clean = (verifiedTabTestCode ?? waybillQuery).trim().toUpperCase();
    return (
      state.orders.find((o) => o.waybillCode.toUpperCase() === clean) ??
      state.orders[0]
    );
  }, [verifiedTabRemote, verifiedTabTestCode, waybillQuery, state.orders]);

  const trackedOrigin = useMemo(
    () =>
      state.provinces.find((p) => p.id === trackedOrder.originProvinceId) ??
      state.provinces[0],
    [state.provinces, trackedOrder.originProvinceId],
  );
  const trackedDest = useMemo(
    () =>
      state.provinces.find((p) => p.id === trackedOrder.destProvinceId) ??
      state.provinces[1],
    [state.provinces, trackedOrder.destProvinceId],
  );
  const trackedOriginPoint = useMemo<[number, number]>(
    () => [trackedOrigin.centerLng, trackedOrigin.centerLat],
    [trackedOrigin.centerLng, trackedOrigin.centerLat],
  );
  const trackedDestPoint = useMemo<[number, number]>(
    () => [trackedDest.centerLng, trackedDest.centerLat],
    [trackedDest.centerLng, trackedDest.centerLat],
  );
  const trackedLegs = useMemo(
    () =>
      verifiedTabRemote?.legs?.length
        ? verifiedTabRemote.legs.map((l) => ({
            ...l,
            district: l.district ?? undefined,
            selectedRouteName: l.selectedRouteName ?? undefined,
            selectedDistanceKm: l.selectedDistanceKm ?? undefined,
            selectedEtaMinutes: l.selectedEtaMinutes ?? undefined,
            selectedPolyline: state.shipmentLegs.find((x) => x.id === l.id)?.selectedPolyline,
          }))
        : state.shipmentLegs.filter((l) => l.orderId === trackedOrder.id),
    [verifiedTabRemote, state.shipmentLegs, trackedOrder.id],
  );
  const driverChosenLeg = useMemo(
    () => trackedLegs.find((l) => l.selectedRouteName || l.selectedPolyline?.length),
    [trackedLegs],
  );
  const trackedHistory = useMemo(
    () =>
      (verifiedTabRemote?.histories?.length
        ? verifiedTabRemote.histories
        : state.statusHistories.filter((h) => h.orderId === trackedOrder.id)
      ).slice(0, 4),
    [verifiedTabRemote, state.statusHistories, trackedOrder.id],
  );
  const baseTrackedPolyline = useMemo(
    () =>
      driverChosenLeg?.selectedPolyline ??
      buildVietnamCorridorPolyline(trackedOriginPoint, trackedDestPoint, 'CT01'),
    [driverChosenLeg?.selectedPolyline, trackedOriginPoint, trackedDestPoint],
  );
  const trackedPolyline = useRealRoadPolyline(
    trackedOriginPoint,
    trackedDestPoint,
    baseTrackedPolyline,
    'CT01',
    lookupTab === 'TRACKING' && homeTrackingUnlocked,
  );
  const trackedTelemetry = useMemo(
    () => computeLiveTrackingTelemetry(trackedOrder, trackedPolyline, liveNowMs),
    [trackedOrder, trackedPolyline, liveNowMs],
  );
  const trackedArrival = useMemo(
    () => computeOrderArrivalAssessment(trackedOrder, liveNowMs),
    [trackedOrder, liveNowMs],
  );

  // News articles for Section 3 (Image 3: 1 featured left + 3 right)
  const publishedNews = useMemo(
    () => state.newsArticles.filter((n) => n.active),
    [state.newsArticles],
  );
  const featuredArticle =
    publishedNews.find((n) => n.featured) ?? publishedNews[0] ?? null;
  const secondaryArticles = useMemo(
    () =>
      publishedNews
        .filter((n) => n.id !== featuredArticle?.id)
        .slice(0, 3),
    [publishedNews, featuredArticle?.id],
  );

  const handleTrackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = waybillQuery.trim().toUpperCase();
    const cleanedLast4 = phoneLast4Query.trim();
    if (cleaned.length < 3) {
      setTrackError('Vui lòng nhập mã vận đơn tối thiểu 3 ký tự.');
      document.getElementById('home-waybill-query')?.focus();
      return;
    }
    if (!/^\d{4}$/.test(cleanedLast4)) {
      setTrackError('Vui lòng nhập đúng 4 số cuối SĐT người gửi hoặc người nhận.');
      document.getElementById('home-phone-last4')?.focus();
      return;
    }
    setTrackError(null);
    navigate(`/tra-cuu/${encodeURIComponent(cleaned)}?phoneLast4=${encodeURIComponent(cleanedLast4)}`);
  };

  const handleTabVerifySubmit = tabVerifyForm.handleSubmit(
    async (values) => {
      const cleanCode = values.waybillCode.trim().toUpperCase();
      const last4 = values.phoneLast4.trim();
      const capCode = values.captchaCode.trim().toUpperCase();
      setTabTrackError(null);
      setTabVerifying(true);
      try {
        if (isTabTest) {
          if (!verifyTabTestCaptcha(capCode)) {
            setTabTrackError('Mã CAPTCHA không chính xác. Vui lòng thử lại.');
            tabVerifyForm.setValue('captchaCode', '');
            void loadTabCaptcha();
            return;
          }
          const matched = state.orders.find(
            (o) =>
              o.waybillCode.toUpperCase() === cleanCode &&
              matchesPhoneLast4(last4, o.senderPhone, o.receiverPhone),
          );
          if (!matched) {
            setTabTrackError('Mã vận đơn hoặc 4 số cuối SĐT không khớp.');
            tabVerifyForm.setValue('captchaCode', '');
            void loadTabCaptcha();
            return;
          }
          setVerifiedTabTestCode(cleanCode);
          tabVerifyForm.setValue('captchaCode', '');
          return;
        }
        const res = await backendApi.verifyTracking({
          waybillCode: cleanCode,
          phoneLast4: last4,
          captchaId: tabCaptchaId,
          captchaCode: capCode,
        });
        try {
          window.sessionStorage.setItem(
            `sfd_track_token_${res.waybillCode}`,
            res.trackingToken,
          );
        } catch {
          // ignore
        }
        setVerifiedTabRemote(res.tracking);
        tabVerifyForm.setValue('captchaCode', '');
        void loadTabCaptcha();
      } catch (err) {
        setTabTrackError(
          err instanceof Error ? err.message : 'Xác thực tra cứu thất bại.',
        );
        tabVerifyForm.setValue('captchaCode', '');
        void loadTabCaptcha();
      } finally {
        setTabVerifying(false);
      }
    },
    (formErrs) => {
      if (formErrs.waybillCode) tabVerifyForm.setFocus('waybillCode');
      else if (formErrs.phoneLast4) tabVerifyForm.setFocus('phoneLast4');
      else if (formErrs.captchaCode) tabVerifyForm.setFocus('captchaCode');
    },
  );

  const handleHubUseLocation = async () => {
    setHubLocating(true);
    setHubGpsError(false);
    setHubGpsStatus('Đang lấy định vị GPS chính xác từ thiết bị...');
    const res = await requestAccurateUserLocation();
    setHubLocating(false);
    if (res.ok && res.coords) {
      setHubProvinceId('ALL');
      setHubDistrict('ALL');
      setSelectedHubId(null);
      setHubLocation({ lat: res.coords.lat, lng: res.coords.lng });
      setHubGpsStatus(res.message);
      return;
    }
    setHubGpsError(true);
    setHubGpsStatus(res.message);
  };

  return (
    <PublicLayout>
      {/* SECTION 1 (Ảnh 1): Full-Width Sliding Hero Banner + Quick Waybill Search */}
      <HeroBannerCarousel banners={activeHeroBanners}>
        <form
          noValidate
          onSubmit={handleTrackSubmit}
          className={`flex flex-col gap-2 rounded-xl border-2 bg-white/95 p-1.5 shadow-xl backdrop-blur-xs sm:flex-row sm:items-center ${
            trackError ? 'border-[#DC2626]' : 'border-white/70'
          }`}
        >
          <div className="flex flex-1 items-center gap-2">
            <Search className="ml-2.5 h-4 w-4 shrink-0 text-[#64748B]" />
            <input
              id="home-waybill-query"
              name="waybillQuery"
              type="text"
              value={waybillQuery}
              onChange={(e) => {
                setWaybillQuery(e.target.value);
                if (e.target.value.trim().length >= 3) setTrackError(null);
              }}
              onBlur={() => {
                if (waybillQuery.trim().length > 0 && waybillQuery.trim().length < 3) {
                  setTrackError('Vui lòng nhập mã vận đơn tối thiểu 3 ký tự.');
                }
              }}
              placeholder="Nhập mã vận đơn để tra cứu hành trình..."
              className="h-9 flex-1 bg-transparent px-1 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-hidden"
            />
          </div>
          <div className="flex items-center gap-1.5 border-t border-slate-200 pt-1.5 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-2">
            <input
              id="home-phone-last4"
              name="phoneLast4"
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={phoneLast4Query}
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, '').slice(0, 4);
                setPhoneLast4Query(v);
                if (/^\d{4}$/.test(v)) setTrackError(null);
              }}
              placeholder="4 số cuối SĐT"
              aria-label="4 số cuối số điện thoại"
              className="h-9 w-28 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-center text-xs font-bold tracking-widest text-[#0F172A] placeholder:tracking-normal placeholder:font-normal placeholder:text-[#94A3B8] focus:border-[#0F4C81] focus:outline-hidden"
            />
            <button
              type="button"
              onClick={() => navigate('/tra-cuu')}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs font-semibold text-[#475569] hover:bg-slate-50"
            >
              <QrCode className="h-4 w-4 text-[#0F4C81]" />
              Tra cứu Captcha
            </button>
            <button
              type="submit"
              className="h-9 rounded-lg bg-[#F97316] px-4 text-xs font-bold text-white hover:bg-[#EA580C]"
            >
              Tra cứu ngay
            </button>
          </div>
        </form>
        {trackError && (
          <p role="alert" className="mt-1.5 text-center text-xs font-semibold text-red-200">
            {trackError}
          </p>
        )}
      </HeroBannerCarousel>

      {/* SECTION 2 (Ảnh 2): TRA CỨU NHANH — Tìm bưu cục / Ước tính cước phí / Hành trình */}
      <section id="tra-cuu-nhanh" className="mx-auto max-w-[1320px] px-6 py-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-extrabold tracking-tight text-[#0F172A] uppercase">
              Tra cứu nhanh
            </h2>
            <p className="mt-1 text-xs text-[#64748B]">
              Tìm kiếm {activeHubs.length.toLocaleString('vi-VN')} điểm trung chuyển &amp; bưu cục toàn quốc, ước tính
              cước đường bộ hoặc theo dõi lộ trình trực tiếp
            </p>
          </div>

          <div className="inline-flex flex-wrap gap-1.5 rounded-xl border border-[#E2E8F0] bg-white p-1.5 shadow-xs">
            <button
              type="button"
              onClick={() => setLookupTab('HUBS')}
              className={`rounded-lg px-4 py-2 text-xs font-bold transition ${
                lookupTab === 'HUBS'
                  ? 'bg-[#EFF6FF] text-[#0F4C81]'
                  : 'text-[#475569] hover:bg-slate-50'
              }`}
            >
              Tìm bưu cục
            </button>
            <button
              type="button"
              onClick={() => setLookupTab('QUOTE')}
              className={`rounded-lg px-4 py-2 text-xs font-bold transition ${
                lookupTab === 'QUOTE'
                  ? 'bg-[#EFF6FF] text-[#0F4C81]'
                  : 'text-[#475569] hover:bg-slate-50'
              }`}
            >
              Ước tính cước phí
            </button>
            <button
              type="button"
              onClick={() => setLookupTab('TRACKING')}
              className={`rounded-lg px-4 py-2 text-xs font-bold transition ${
                lookupTab === 'TRACKING'
                  ? 'bg-[#EFF6FF] text-[#0F4C81]'
                  : 'text-[#475569] hover:bg-slate-50'
              }`}
            >
              Theo dõi hành trình
            </button>
          </div>
        </div>

        {/* TAB 1: Embedded GHN-style Post Office / Hub Map */}
        {lookupTab === 'HUBS' && (
          <div className="relative mt-5 h-[600px] w-full overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-sm">
            <VietnamHubMap
              allHubs={activeHubs}
              filteredHubIds={filteredHubIdSet}
              selectedHubId={selectedHubId}
              onSelectHub={setSelectedHubId}
              userLocation={hubLocation}
              mode="ghn"
              leftOverlayPadding={364}
            />

            {/* Floating Left Search Card inside Embedded Map (Image 2) */}
            <aside className="absolute top-4 bottom-4 left-4 z-10 flex w-[348px] flex-col overflow-hidden rounded-xl bg-white shadow-[0_8px_28px_rgba(16,24,40,0.16)]">
              <div className="space-y-2.5 px-4 pt-4 pb-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-[#0F4C81]">
                    Tra cứu bưu cục
                  </h3>
                  <Link
                    to="/mang-luoi-buu-cuc"
                    className="text-[11px] font-bold text-[#C2410C] hover:underline"
                  >
                    Mở toàn màn hình →
                  </Link>
                </div>

                <ProvinceWardSlashInput
                  provinces={state.provinces}
                  hubs={state.hubs}
                  value={hubQuery}
                  onChange={(nextVal) => {
                    setHubQuery(nextVal);
                    if (nextVal.includes('/')) {
                      setHubProvinceId('ALL');
                      setHubDistrict('ALL');
                    }
                    setSelectedHubId(null);
                  }}
                  onSelectSuggestion={(sug) => {
                    setHubProvinceId(sug.provinceId);
                    setHubDistrict(sug.ward ?? 'ALL');
                    setSelectedHubId(null);
                  }}
                  onClear={() => {
                    setHubProvinceId('ALL');
                    setHubDistrict('ALL');
                    setSelectedHubId(null);
                  }}
                  placeholder="Gõ Tỉnh/TP / Phường/Xã (VD: Hà Nội / Gia Thụy)..."
                  inputClassName="h-9"
                />

                <div className="grid grid-cols-2 gap-2">
                  <select
                    aria-label="Chọn Tỉnh/Thành phố"
                    value={hubProvinceId}
                    onChange={(e) => {
                      setHubProvinceId(e.target.value);
                      setHubDistrict('ALL');
                      setSelectedHubId(null);
                    }}
                    className="h-9 rounded-lg border border-[#E4E4E7] bg-white px-2 text-xs font-medium text-[#18181B]"
                  >
                    <option value="ALL">Tất cả tỉnh/thành</option>
                    {state.provinces.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Chọn Phường/Xã / Khu vực"
                    disabled={hubProvinceId === 'ALL'}
                    value={hubDistrict}
                    onChange={(e) => {
                      setHubDistrict(e.target.value);
                      setSelectedHubId(null);
                    }}
                    className="h-9 rounded-lg border border-[#E4E4E7] bg-white px-2 text-xs font-medium text-[#18181B] disabled:bg-slate-100 disabled:text-[#A1A1AA]"
                  >
                    <option value="ALL">Tất cả phường/xã / khu vực</option>
                    {hubDistricts.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  disabled={hubLocating}
                  onClick={handleHubUseLocation}
                  className="flex h-8 w-full items-center justify-center gap-1.5 rounded-full border border-[#D4D4D8] bg-white text-xs font-semibold text-[#0F4C81] hover:bg-slate-50 disabled:opacity-60"
                >
                  <LocateFixed className={`h-3.5 w-3.5 text-[#F97316] ${hubLocating ? 'animate-spin' : ''}`} />
                  {hubLocating ? 'Đang lấy định vị...' : 'Vị trí của tôi'}
                </button>
                {hubGpsStatus && (
                  <div className={`space-y-1 text-[11px] font-medium ${hubGpsError ? 'text-[#B91C1C]' : 'text-[#0F4C81]'}`}>
                    <p>{hubGpsStatus}</p>
                    {hubGpsError && (
                      <button
                        type="button"
                        onClick={() => {
                          setHubProvinceId('ALL');
                          setHubDistrict('ALL');
                          setHubLocation({ lat: 21.0368, lng: 105.7824 });
                          setHubGpsError(false);
                          setHubGpsStatus('Đang dùng tọa độ mẫu Cầu Giấy, Hà Nội (21.0368, 105.7824).');
                        }}
                        className="font-bold text-[#C2410C] underline"
                      >
                        Dùng thử vị trí mẫu Cầu Giấy, Hà Nội
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between border-y border-[#E4E4E7] px-4 py-2 text-xs">
                <span className="font-semibold text-[#52525B]">
                  {filteredHubs.length} bưu cục
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setHubQuery('');
                    setHubProvinceId('ALL');
                    setHubDistrict('ALL');
                    setHubLocation(null);
                    setHubGpsStatus(null);
                    setHubGpsError(false);
                    setSelectedHubId(null);
                  }}
                  className="font-bold text-[#C2410C] hover:underline"
                >
                  Xoá bộ lọc
                </button>
              </div>

              <div className="thin-scroll flex-1 space-y-2.5 overflow-y-auto px-4 py-3">
                {visibleHubs.map((hub) => (
                  <EmbeddedHubCard
                    key={hub.id}
                    hub={hub}
                    active={hub.id === selectedHubId}
                    distKm={distanceLookup.get(hub.id)}
                    onSelect={setSelectedHubId}
                  />
                ))}
                {visibleHubLimit < filteredHubs.length && (
                  <button
                    type="button"
                    onClick={() =>
                      setHubWindow({
                        key: hubFilterKey,
                        limit: Math.min(
                          filteredHubs.length,
                          visibleHubLimit + EMBED_HUB_PAGE_SIZE,
                        ),
                      })
                    }
                    className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] py-2 text-xs font-semibold text-[#0F4C81] hover:bg-slate-100"
                  >
                    Xem thêm ({filteredHubs.length - visibleHubLimit} bưu cục)
                  </button>
                )}
              </div>
            </aside>
          </div>
        )}

        {/* TAB 2: Embedded Road Fee Estimator */}
        {lookupTab === 'QUOTE' && (
          <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs lg:col-span-6">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-base font-bold text-[#0F172A]">
                  Ước tính cước Đường bộ nhanh
                </h3>
                <ToneBadge tone="navy">
                  {ZONE_LABELS[activeQuote.zoneType]} • ~
                  {activeQuote.standardDistanceKm} km
                </ToneBadge>
              </div>

              <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-end gap-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#475569]">
                    Mốc Tỉnh đi
                  </label>
                  <select
                    aria-label="Mốc Tỉnh đi"
                    value={originId}
                    onChange={(e) => setOriginId(e.target.value)}
                    className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-sm font-medium"
                  >
                    {state.provinces.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  aria-label="Đảo mốc Tỉnh"
                  onClick={() => {
                    setOriginId(destId);
                    setDestId(originId);
                  }}
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#475569] hover:bg-slate-50"
                >
                  <ArrowLeftRight className="h-4 w-4" />
                </button>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#475569]">
                    Mốc Tỉnh đến
                  </label>
                  <select
                    aria-label="Mốc Tỉnh đến"
                    value={destId}
                    onChange={(e) => setDestId(e.target.value)}
                    className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-sm font-medium"
                  >
                    {state.provinces.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="mt-3.5 grid grid-cols-[96px_124px_minmax(0,1fr)] gap-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#475569]">
                    Khối lượng (kg)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    value={weightKg}
                    onChange={(e) => setWeightKg(Number(e.target.value) || 1)}
                    className="h-10 w-full rounded-lg border border-[#CBD5E1] px-2.5 text-sm font-semibold tabular-nums"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#475569]">
                    D×R×C (cm)
                  </label>
                  <input
                    type="text"
                    value={dimText}
                    onChange={(e) => setDimText(e.target.value)}
                    className="h-10 w-full rounded-lg border border-[#CBD5E1] px-2.5 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#475569]">
                    Loại hàng hóa
                  </label>
                  <select
                    value={cargoType}
                    onChange={(e) => setCargoType(e.target.value as CargoType)}
                    className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-2 text-xs font-medium"
                  >
                    {(Object.keys(CARGO_LABELS) as CargoType[]).map((c) => (
                      <option key={c} value={c}>
                        {CARGO_LABELS[c]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="mt-4">
                <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-[#475569]">
                  <span>Phương tiện vận tải đường bộ</span>
                  <span className="text-[11px] text-[#64748B]">
                    Xe máy: nội tỉnh ≤ {MOTORBIKE_MAX_DISTANCE_KM} km • Chuẩn / Nhanh / Hỏa tốc
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {VEHICLES.map((v) => {
                    const check = isVehicleAllowed(v, {
                      cargoType,
                      actualWeightKg: weightKg,
                      lengthCm: parsedDims.l,
                      widthCm: parsedDims.w,
                      heightCm: parsedDims.h,
                      originProvinceId: originId,
                      destProvinceId: destId,
                      distanceKm: activeQuote.standardDistanceKm,
                    });
                    const active = vehicleType === v && check.allowed;
                    return (
                      <button
                        key={v}
                        type="button"
                        disabled={!check.allowed}
                        title={check.reason}
                        onClick={() => {
                          setVehicleType(v);
                          if (v === 'MOTORBIKE' && selectedSpeed === 'ECONOMY') {
                            setSelectedSpeed('STANDARD');
                          }
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                          !check.allowed
                            ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 line-through'
                            : active
                              ? 'border-[#0F4C81] bg-[#0F4C81] text-white'
                              : 'border-[#E2E8F0] bg-white text-[#334155] hover:border-[#0F4C81]'
                        }`}
                      >
                        {VEHICLE_LABELS[v]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                {speedQuotes.map(({ speed, quote }) => {
                  const speedCheck = isSpeedAllowedForVehicle(vehicleType, speed);
                  const active = selectedSpeed === speed && speedCheck.allowed;
                  return (
                    <button
                      key={speed}
                      type="button"
                      disabled={!speedCheck.allowed}
                      title={speedCheck.reason}
                      onClick={() => setSelectedSpeed(speed)}
                      className={`relative rounded-xl border p-3 text-left transition ${
                        !speedCheck.allowed
                          ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 opacity-65'
                          : active
                            ? 'border-[#F97316] bg-[#FFF7ED]'
                            : 'border-[#E2E8F0] bg-white hover:border-[#CBD5E1]'
                      }`}
                    >
                      {speed === 'FAST' && speedCheck.allowed && (
                        <span className="absolute top-2 right-2 rounded-full bg-[#F97316] px-2 py-0.5 text-[10px] font-bold text-white">
                          Phổ biến
                        </span>
                      )}
                      <div className="text-xs font-bold text-[#0F172A]">
                        {SPEED_LABELS[speed].split(' (')[0]}
                      </div>
                      <div className="mt-1 text-lg font-extrabold text-[#0F4C81] tabular-nums">
                        {speedCheck.allowed ? formatVnd(quote.totalShippingFee) : 'Không áp dụng'}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#64748B]">
                        {speedCheck.allowed ? quote.etaLabel : 'Xe tải / Van mới hỗ trợ'}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 flex items-center gap-2">
                <Link
                  to={`/portal/orders/create?origin=${originId}&dest=${destId}&speed=${selectedSpeed}&vehicle=${vehicleType}&weight=${weightKg}`}
                  className="flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-[#F97316] px-4 text-xs font-bold text-white shadow-xs hover:bg-[#EA580C]"
                >
                  Tạo vận đơn với gói này
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/uoc-tinh-cuoc"
                  className="flex h-10 items-center justify-center rounded-xl border border-[#CBD5E1] px-4 text-xs font-semibold text-[#0F4C81] hover:bg-slate-50"
                >
                  Bảng giá Tuyến tỉnh
                </Link>
              </div>
            </div>

            <div className="flex flex-col rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs lg:col-span-6">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-base font-bold text-[#0F172A]">
                  Tuyến đường bộ chuẩn cặp Tỉnh
                </h3>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-[#334155]">
                  {quoteOriginProv.name} → {quoteDestProv.name}
                </span>
              </div>
              <VietnamCorridorMap
                originName={quoteOriginProv.name}
                destName={quoteDestProv.name}
                originPoint={quoteOriginPoint}
                destPoint={quoteDestPoint}
                heightClass="h-[360px]"
              />
            </div>
          </div>
        )}

        {/* TAB 3: Embedded Waybill Corridor Tracker (Protected by Phone Last 4 + CAPTCHA) */}
        {lookupTab === 'TRACKING' && (
          <div className="mt-5 rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs dark:border-slate-700 dark:bg-slate-900">
            {!homeTrackingUnlocked ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="flex items-center gap-2 text-lg font-bold text-[#0F172A] dark:text-slate-100">
                      <Lock className="h-4 w-4 text-[#F97316]" />
                      Xác thực tra cứu hành trình vận đơn
                    </h3>
                    <p className="mt-1 text-xs text-[#475569] dark:text-slate-400">
                      Nhập mã vận đơn, 4 số cuối SĐT người gửi/nhận và mã CAPTCHA để xem lộ trình đã bảo mật.
                    </p>
                  </div>
                  <Link
                    to="/tra-cuu"
                    className="text-xs font-bold text-[#0F4C81] hover:underline dark:text-sky-400"
                  >
                    Mở trang tra cứu đầy đủ →
                  </Link>
                </div>

                <form
                  noValidate
                  onSubmit={handleTabVerifySubmit}
                  className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 lg:grid-cols-12 lg:items-start dark:border-slate-700 dark:bg-slate-800/60"
                >
                  <div className="lg:col-span-4">
                    <label
                      htmlFor="home-tab-waybill"
                      className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      Mã vận đơn
                      <RequiredMark />
                    </label>
                    <input
                      id="home-tab-waybill"
                      type="text"
                      {...tabVerifyForm.register('waybillCode')}
                      placeholder="VD: SFD-2612-88412"
                      className={`h-[50px] w-full rounded-lg border px-3 text-sm font-semibold uppercase ${
                        tabVerifyForm.formState.errors.waybillCode
                          ? errorInputClass
                          : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-950'
                      }`}
                    />
                    <FieldError message={tabVerifyForm.formState.errors.waybillCode?.message} />
                  </div>
                  <div className="lg:col-span-3">
                    <label
                      htmlFor="home-tab-phone4"
                      className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      4 số cuối SĐT
                      <RequiredMark />
                    </label>
                    <input
                      id="home-tab-phone4"
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      {...tabVerifyForm.register('phoneLast4')}
                      placeholder="4 số cuối..."
                      className={`h-[50px] w-full rounded-lg border px-3 text-sm font-bold tracking-[0.2em] ${
                        tabVerifyForm.formState.errors.phoneLast4
                          ? errorInputClass
                          : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-950'
                      }`}
                    />
                    <FieldError message={tabVerifyForm.formState.errors.phoneLast4?.message} />
                  </div>
                  <div className="lg:col-span-3">
                    <CaptchaChallengeBox
                      inputId="home-tab-captcha-input"
                      imageSvg={tabCaptchaSvg}
                      captchaCode={tabVerifyForm.watch('captchaCode')}
                      onCaptchaCodeChange={(v) =>
                        tabVerifyForm.setValue('captchaCode', v, { shouldValidate: true })
                      }
                      onRefresh={() => void loadTabCaptcha()}
                      loading={tabCaptchaLoading}
                      error={tabVerifyForm.formState.errors.captchaCode?.message ?? tabCaptchaError}
                      compact
                    />
                  </div>
                  <div className="pt-5 lg:col-span-2">
                    <button
                      type="submit"
                      disabled={tabVerifying}
                      className="inline-flex h-[50px] w-full items-center justify-center gap-1.5 rounded-lg bg-[#F97316] px-4 text-xs font-bold text-white hover:bg-[#EA580C] disabled:opacity-60"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      {tabVerifying ? 'Đang kiểm tra...' : 'Xác thực'}
                    </button>
                  </div>
                </form>
                {tabTrackError && (
                  <p role="alert" className="text-xs font-semibold text-[#DC2626]">
                    {tabTrackError}
                  </p>
                )}
              </div>
            ) : (
              <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg font-bold text-[#0F172A]">
                Theo dõi hành trình thực tế — Mã: {trackedOrder.waybillCode}
              </h3>
              <div className="flex items-center gap-2 text-xs">
                <ToneBadge tone={trackedArrival.arrived ? 'green' : 'navy'}>
                  {trackedArrival.arrived ? 'Hàng đã đến nơi' : trackedArrival.headline}
                </ToneBadge>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-[#334155]">
                  {trackedArrival.routeTierLabel} • {trackedOrigin.name} → {trackedDest.name}
                </span>
              </div>
            </div>

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569]">
              <span>
                Người nhận:{' '}
                <strong>
                  {currentUser && !verifiedTabRemote?.financialsRedacted
                    ? trackedOrder.receiverName
                    : maskName(trackedOrder.receiverName)}{' '}
                  • {maskPhone(trackedOrder.receiverPhone)}
                </strong>{' '}
                • {trackedArrival.arrived ? trackedArrival.remainingLabel : `Dự kiến đến: ${trackedArrival.estimatedDeliveryFormatted}`}
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setVerifiedTabRemote(null);
                    setVerifiedTabTestCode(null);
                  }}
                  className="font-semibold text-[#64748B] hover:underline"
                >
                  Tra đơn khác
                </button>
                <Link
                  to={`/tra-cuu/${trackedOrder.waybillCode}`}
                  className="font-bold text-[#C2410C] hover:underline"
                >
                  Xem chi tiết hành trình 3 chặng →
                </Link>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="relative lg:col-span-7">
                <VietnamCorridorMap
                  originName={trackedOrigin.name}
                  destName={trackedDest.name}
                  originPoint={trackedOriginPoint}
                  destPoint={trackedDestPoint}
                  activePolyline={trackedPolyline}
                  truckMarker={
                    trackedTelemetry && !trackedArrival.arrived
                      ? {
                          point: trackedTelemetry.point,
                          label: `Lịch trình: ${trackedArrival.progressPct}%`,
                        }
                      : null
                  }
                  heightClass="h-80"
                />
                {driverChosenLeg?.selectedRouteName && (
                  <div className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white/95 px-3 py-1.5 text-xs font-semibold text-[#0F172A] shadow-sm">
                    <Truck className="h-3.5 w-3.5 text-[#F97316]" />
                    Tuyến tài xế chọn: {driverChosenLeg.selectedRouteName} (
                    {driverChosenLeg.selectedDistanceKm} km)
                  </div>
                )}
              </div>

              <div className="space-y-2.5 lg:col-span-5">
                {trackedHistory.map((ev, idx) => (
                  <div
                    key={ev.id}
                    className="flex items-center justify-between gap-3 rounded-lg bg-[#F8FAFC] px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      {idx === 0 ? (
                        <span className="h-2.5 w-2.5 rounded-full bg-[#F97316] ring-4 ring-[#F97316]/20" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      )}
                      <span className="font-semibold text-[#0F172A]">
                        {maskPublicText(ev.title)}
                      </span>
                    </div>
                    <span className="shrink-0 text-[#64748B] tabular-nums">
                      {formatDateTimeVi(ev.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
              </>
            )}
          </div>
        )}
      </section>

      {/* SECTION 3 (Ảnh 3): TIN TỨC MỚI */}
      {featuredArticle && (
        <section className="mx-auto max-w-[1320px] px-6 pt-2 pb-12">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-2xl font-extrabold tracking-tight text-[#0F172A] uppercase">
              Tin tức mới
            </h2>
            <Link
              to="/tin-tuc"
              className="inline-flex h-9 items-center rounded-lg bg-[#0F4C81] px-5 text-xs font-bold text-white shadow-xs transition hover:bg-[#0B3A63]"
            >
              Xem thêm
            </Link>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left 50%: Large Featured Article */}
            <Link
              to={`/tin-tuc/${featuredArticle.slug}`}
              className="group overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xs transition hover:border-[#FDBA74] hover:shadow-md lg:col-span-6"
            >
              <div className="relative aspect-16/10 w-full overflow-hidden bg-slate-100">
                <img
                  src={featuredArticle.thumbnailUrl}
                  alt={featuredArticle.title}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (!img.dataset.fallbackApplied) {
                      img.dataset.fallbackApplied = '1';
                      img.src = '/banners/banner-highway-express.jpg';
                    }
                  }}
                  className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                />
                <span className="absolute top-3 left-3 rounded-full bg-[#F97316] px-3 py-1 text-[10px] font-bold text-white">
                  {featuredArticle.category}
                </span>
              </div>
              <div className="p-5">
                <div className="flex items-center gap-1.5 text-xs text-[#64748B]">
                  <Clock className="h-3.5 w-3.5" />
                  <span>{featuredArticle.publishedDate}</span>
                </div>
                <h3 className="mt-2 line-clamp-2 text-lg leading-snug font-extrabold text-[#0F172A] group-hover:text-[#0F4C81]">
                  {featuredArticle.title}
                </h3>
                <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#475569]">
                  {featuredArticle.summary}
                </p>
              </div>
            </Link>

            {/* Right 50%: 3 Stacked Compact News Cards */}
            <div className="flex flex-col justify-between gap-4 lg:col-span-6">
              {secondaryArticles.map((item) => (
                <Link
                  key={item.id}
                  to={`/tin-tuc/${item.slug}`}
                  className="group flex flex-1 items-center gap-4 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-xs transition hover:border-[#FDBA74] hover:shadow-md"
                >
                  <div className="aspect-16/10 w-44 shrink-0 overflow-hidden rounded-xl bg-slate-100 sm:w-48">
                    <img
                      src={item.thumbnailUrl}
                      alt={item.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        const img = e.currentTarget;
                        if (!img.dataset.fallbackApplied) {
                          img.dataset.fallbackApplied = '1';
                          img.src = '/banners/banner-smart-warehouse.jpg';
                        }
                      }}
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-xs text-[#64748B]">
                      <Clock className="h-3.5 w-3.5" />
                      <span>{item.publishedDate}</span>
                      <span className="rounded bg-[#EFF6FF] px-2 py-0.5 text-[10px] font-bold text-[#0F4C81]">
                        {item.category}
                      </span>
                    </div>
                    <h3 className="mt-2 line-clamp-2 text-sm leading-snug font-bold text-[#0F172A] group-hover:text-[#0F4C81]">
                      {item.title}
                    </h3>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Right-Edge Floating Quick Action Dock (matching Image 2) */}
      <aside
        aria-label="Lối tắt tra cứu nhanh"
        className="fixed top-1/2 right-4 z-20 hidden -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white/95 shadow-lg backdrop-blur-xs xl:flex"
      >
        <Link
          to="/tra-cuu"
          className="flex flex-col items-center gap-1 border-b border-[#E2E8F0] px-3 py-3 text-center text-[11px] font-semibold text-[#0F172A] hover:bg-[#FFF7ED] hover:text-[#C2410C]"
        >
          <PackageSearch className="h-5 w-5 text-[#F97316]" />
          <span>Tra cứu</span>
          <span>đơn hàng</span>
        </Link>
        <a
          href="#tra-cuu-nhanh"
          onClick={() => setLookupTab('HUBS')}
          className="flex flex-col items-center gap-1 border-b border-[#E2E8F0] px-3 py-3 text-center text-[11px] font-semibold text-[#0F172A] hover:bg-[#FFF7ED] hover:text-[#C2410C]"
        >
          <MapPin className="h-5 w-5 text-[#F97316]" />
          <span>Tra cứu</span>
          <span>bưu cục</span>
        </a>
        <a
          href="tel:0368318206"
          title="Gọi Hotline 0368318206"
          className="flex flex-col items-center gap-1 px-3 py-3 text-center text-[11px] font-semibold text-[#0F172A] hover:bg-[#EFF6FF] hover:text-[#0F4C81]"
        >
          <Phone className="h-5 w-5 text-[#F97316]" />
          <span>Hotline</span>
          <span className="text-[10px] font-bold text-[#0F4C81]">0368318206</span>
        </a>
      </aside>
    </PublicLayout>
  );
}
