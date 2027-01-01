import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Archive,
  Copy,
  Eye,
  EyeOff,
  ImagePlus,
  Images,
  Newspaper,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { AdminLayout } from '../../layouts/AdminLayout';
import { useOmniLogiXStore } from '../../store/OmniLogiXContext';
import {
  heroBannerFormSchema,
  newsArticleFormSchema,
  errorInputClass,
  type HeroBannerFormValues,
  type NewsArticleFormValues,
} from '../../validation/schemas';
import { FieldError } from '../../components/ui/FieldError';
import { RequiredMark } from '../../components/ui/FormLabel';
import { ToneBadge } from '../../components/ui/StatusBadge';
import { PageLoadingScreen } from '../../components/ui/PageLoadingScreen';
import { getAuthToken } from '../../services/apiClient';
import type { HeroBanner, NewsArticle } from '../../types/domain';

const PRESET_IMAGES = [
  {
    label: 'Cao tốc Bắc – Nam',
    url: '/banners/banner-highway-express.jpg',
  },
  {
    label: 'Kho phân loại thông minh',
    url: '/banners/banner-smart-warehouse.jpg',
  },
  {
    label: 'Giao nhận Shop & COD',
    url: '/banners/banner-cod-network.jpg',
  },
  {
    label: 'Chiến dịch Tết / Lễ hội',
    url: '/banners/banner-tet-campaign.jpg',
  },
];

const OCCASION_PRESETS = [
  'Mặc định',
  'Tết Nguyên Đán',
  'Ưu đãi Shop TMĐT',
  'Vận hành 24/7',
  'Quốc khánh 2/9',
  'Black Friday / Siêu Sale',
];

const NEWS_CATEGORIES = [
  'Lịch vận hành',
  'Ưu đãi',
  'Vận tải đường bộ',
  'Kiến thức logistics',
  'Tin Logistics Việt Nam',
  'Kho bãi & Phân phối',
  'Giao nhận & Chuyển phát',
  'Hạ tầng Logistics',
  'Công nghệ E-Logistics',
  'Thời sự Logistics',
  'Logistics Xanh',
];

async function compressImageFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh'));
    reader.onload = () => {
      const result = String(reader.result ?? '');
      const img = new Image();
      img.onload = () => {
        const maxW = 1600;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(result);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.onerror = () => resolve(result);
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

export function AdminContentPage() {
  const {
    state,
    syncAdminCmsFromBackend,
    saveHeroBanner,
    toggleHeroBanner,
    deleteHeroBanner,
    saveNewsArticle,
    toggleNewsArticle,
    deleteNewsArticle,
  } = useOmniLogiXStore();

  const [tab, setTab] = useState<'BANNERS' | 'NEWS'>('BANNERS');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'ARCHIVED'>('ALL');
  const [occasionFilter, setOccasionFilter] = useState<string>('ALL');
  const [editingBannerId, setEditingBannerId] = useState<string | null>(null);
  const [editingNewsId, setEditingNewsId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(
    null,
  );
  const [uploadingBannerImg, setUploadingBannerImg] = useState(false);
  const [uploadingNewsImg, setUploadingNewsImg] = useState(false);
  const [isSyncingCms, setIsSyncingCms] = useState(() => Boolean(getAuthToken()));

  useEffect(() => {
    if (!getAuthToken()) return;
    let alive = true;
    void syncAdminCmsFromBackend().finally(() => {
      if (alive) setIsSyncingCms(false);
    });
    return () => {
      alive = false;
    };
  }, [syncAdminCmsFromBackend]);

  const bannerForm = useForm<HeroBannerFormValues>({
    resolver: zodResolver(heroBannerFormSchema),
    mode: 'onBlur',
    defaultValues: {
      title: '',
      subtitle: '',
      imageUrl: '/banners/banner-highway-express.jpg',
      occasionTag: 'Mặc định',
      ctaLabel: 'Tạo đơn ngay',
      ctaLink: '/portal/orders/create',
      secondaryCtaLabel: 'Ước tính cước',
      secondaryCtaLink: '/uoc-tinh-cuoc',
      displayOrder: state.heroBanners.length + 1,
      active: true,
    },
  });

  const newsForm = useForm<NewsArticleFormValues>({
    resolver: zodResolver(newsArticleFormSchema),
    mode: 'onBlur',
    defaultValues: {
      title: '',
      summary: '',
      content: '',
      thumbnailUrl: '/banners/banner-smart-warehouse.jpg',
      category: 'Ưu đãi',
      publishedDate: '',
      featured: false,
      active: true,
    },
  });

  const occasions = useMemo(() => {
    const tags = new Set<string>(OCCASION_PRESETS);
    state.heroBanners.forEach((b) => {
      if (b.occasionTag) tags.add(b.occasionTag);
    });
    return ['ALL', ...Array.from(tags)];
  }, [state.heroBanners]);

  const filteredBanners = useMemo(() => {
    return [...state.heroBanners]
      .sort((a, b) => Number(b.active) - Number(a.active) || a.displayOrder - b.displayOrder)
      .filter((b) => {
        if (statusFilter === 'ACTIVE' && !b.active) return false;
        if (statusFilter === 'ARCHIVED' && b.active) return false;
        if (occasionFilter !== 'ALL' && b.occasionTag !== occasionFilter) return false;
        return true;
      });
  }, [state.heroBanners, statusFilter, occasionFilter]);

  const activeBannerCount = state.heroBanners.filter((b) => b.active).length;
  const archivedBannerCount = state.heroBanners.length - activeBannerCount;

  const watchBannerImage = bannerForm.watch('imageUrl');
  const watchNewsThumb = newsForm.watch('thumbnailUrl');

  const handleBannerFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingBannerImg(true);
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      bannerForm.setValue('imageUrl', dataUrl, { shouldValidate: true });
      setFeedback({ tone: 'ok', text: `Đã tải ảnh "${file.name}" vào khung xem trước.` });
    } catch {
      setFeedback({ tone: 'err', text: 'Không thể đọc tệp ảnh vừa chọn.' });
    } finally {
      setUploadingBannerImg(false);
    }
  };

  const handleNewsFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingNewsImg(true);
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      newsForm.setValue('thumbnailUrl', dataUrl, { shouldValidate: true });
    } finally {
      setUploadingNewsImg(false);
    }
  };

  const onSaveBanner = bannerForm.handleSubmit(async (values) => {
    setFeedback(null);
    const res = await saveHeroBanner({
      id: editingBannerId ?? undefined,
      title: values.title,
      subtitle: values.subtitle,
      imageUrl: values.imageUrl,
      occasionTag: values.occasionTag,
      ctaLabel: values.ctaLabel,
      ctaLink: values.ctaLink,
      secondaryCtaLabel: values.secondaryCtaLabel || null,
      secondaryCtaLink: values.secondaryCtaLink || null,
      displayOrder: values.displayOrder,
      active: values.active,
    });
    if (!res.ok) {
      setFeedback({ tone: 'err', text: res.error || 'Lưu banner thất bại' });
      return;
    }
    setEditingBannerId(null);
    bannerForm.reset({
      title: '',
      subtitle: '',
      imageUrl: '/banners/banner-highway-express.jpg',
      occasionTag: 'Mặc định',
      ctaLabel: 'Tạo đơn ngay',
      ctaLink: '/portal/orders/create',
      secondaryCtaLabel: 'Ước tính cước',
      secondaryCtaLink: '/uoc-tinh-cuoc',
      displayOrder: state.heroBanners.length + 2,
      active: true,
    });
    setFeedback({
      tone: 'ok',
      text: editingBannerId
        ? `Đã cập nhật banner "${res.data?.title}".`
        : `Đã lưu banner "${res.data?.title}" (${res.data?.active ? 'Đang trượt trên Trang chủ' : 'Đã lưu kho để tái sử dụng'}).`,
    });
  });

  const handleEditBanner = (b: HeroBanner) => {
    setEditingBannerId(b.id);
    bannerForm.reset({
      title: b.title,
      subtitle: b.subtitle,
      imageUrl: b.imageUrl,
      occasionTag: b.occasionTag,
      ctaLabel: b.ctaLabel,
      ctaLink: b.ctaLink,
      secondaryCtaLabel: b.secondaryCtaLabel ?? '',
      secondaryCtaLink: b.secondaryCtaLink ?? '',
      displayOrder: b.displayOrder,
      active: b.active,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDuplicateBanner = (b: HeroBanner) => {
    setEditingBannerId(null);
    bannerForm.reset({
      title: `${b.title} (Bản sao)`,
      subtitle: b.subtitle,
      imageUrl: b.imageUrl,
      occasionTag: b.occasionTag,
      ctaLabel: b.ctaLabel,
      ctaLink: b.ctaLink,
      secondaryCtaLabel: b.secondaryCtaLabel ?? '',
      secondaryCtaLink: b.secondaryCtaLink ?? '',
      displayOrder: state.heroBanners.length + 1,
      active: false,
    });
    setFeedback({
      tone: 'ok',
      text: `Đã nhân bản "${b.title}" vào biểu mẫu — chỉnh Dịp sử dụng rồi bấm Lưu để tái sử dụng!`,
    });
  };

  const onSaveNews = newsForm.handleSubmit(async (values) => {
    setFeedback(null);
    const res = await saveNewsArticle({
      id: editingNewsId ?? undefined,
      title: values.title,
      summary: values.summary,
      content: values.content,
      thumbnailUrl: values.thumbnailUrl,
      category: values.category,
      publishedDate: values.publishedDate || '',
      featured: values.featured,
      active: values.active,
    });
    if (!res.ok) {
      setFeedback({ tone: 'err', text: res.error || 'Lưu bài viết thất bại' });
      return;
    }
    setEditingNewsId(null);
    newsForm.reset({
      title: '',
      summary: '',
      content: '',
      thumbnailUrl: '/banners/banner-smart-warehouse.jpg',
      category: 'Ưu đãi',
      publishedDate: '',
      featured: false,
      active: true,
    });
    setFeedback({
      tone: 'ok',
      text: `Đã lưu bài viết "${res.data?.title}" lên Tin tức Trang chủ.`,
    });
  });

  const handleEditNews = (n: NewsArticle) => {
    setEditingNewsId(n.id);
    newsForm.reset({
      title: n.title,
      summary: n.summary,
      content: n.content,
      thumbnailUrl: n.thumbnailUrl,
      category: n.category,
      publishedDate: n.publishedDate,
      featured: n.featured,
      active: n.active,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <AdminLayout>
      <div className="space-y-6 p-6">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-white px-6 py-4 shadow-xs">
          <div>
            <h1 className="text-xl font-extrabold text-[#0F172A]">
              Quản trị Banner Trượt Trang chủ &amp; Tin tức Logistics
            </h1>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Thêm không giới hạn ảnh trượt Hero Banner, lưu kho theo dịp Lễ/Tết để tái sử dụng chỉ với 1 bấm, và đăng tin ưu đãi Logistics.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <ToneBadge tone="navy">{activeBannerCount} Banner đang chạy</ToneBadge>
            <ToneBadge tone="orange">{archivedBannerCount} Banner lưu kho</ToneBadge>
          </div>
        </header>

        {(isSyncingCms || uploadingBannerImg || uploadingNewsImg) && (
          <PageLoadingScreen
            variant="inline"
            label={
              uploadingBannerImg || uploadingNewsImg
                ? 'Đang xử lý & tối ưu hình ảnh...'
                : 'Đang đồng bộ banner & tin tức từ máy chủ...'
            }
          />
        )}

        {feedback && (
          <div
            role="status"
            className={`rounded-xl border px-4 py-3 text-xs font-semibold ${
              feedback.tone === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-200 bg-red-50 text-red-700'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Section Tabs */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab('BANNERS')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold shadow-xs transition ${
              tab === 'BANNERS'
                ? 'bg-[#0F4C81] text-white'
                : 'border border-[#E2E8F0] bg-white text-[#475569] hover:bg-slate-50'
            }`}
          >
            <Images className="h-4 w-4" />
            Banner Trượt &amp; Kho Dịp Lễ ({state.heroBanners.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('NEWS')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold shadow-xs transition ${
              tab === 'NEWS'
                ? 'bg-[#0F4C81] text-white'
                : 'border border-[#E2E8F0] bg-white text-[#475569] hover:bg-slate-50'
            }`}
          >
            <Newspaper className="h-4 w-4" />
            Tin tức Logistics &amp; Ưu đãi ({state.newsArticles.length})
          </button>
        </div>

        {tab === 'BANNERS' && (
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            {/* LEFT: Add / Edit Banner Form */}
            <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs xl:col-span-5">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A]">
                  <ImagePlus className="h-4 w-4 text-[#F97316]" />
                  {editingBannerId ? 'Chỉnh sửa Banner Trượt' : 'Thêm Banner Mới (Không giới hạn)'}
                </h2>
                {editingBannerId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingBannerId(null);
                      bannerForm.reset();
                    }}
                    className="text-xs font-semibold text-[#64748B] hover:text-[#0F172A]"
                  >
                    Hủy sửa
                  </button>
                )}
              </div>

              <form noValidate onSubmit={onSaveBanner} className="mt-4 space-y-3.5 text-xs">
                <div>
                  <label className="mb-1 block font-semibold text-[#334155]">
                    Tiêu đề hiển thị trên Banner
                    <RequiredMark />
                  </label>
                  <input
                    {...bannerForm.register('title')}
                    placeholder="VD: Giao nhanh xuyên Tết 2027 — Cước ưu đãi 15%"
                    className={`h-9 w-full rounded-lg border px-3 focus:outline-hidden ${errorInputClass(Boolean(bannerForm.formState.errors.title))}`}
                  />
                  <FieldError message={bannerForm.formState.errors.title?.message} />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-[#334155]">
                    Mô tả ngắn
                    <RequiredMark />
                  </label>
                  <textarea
                    rows={2}
                    {...bannerForm.register('subtitle')}
                    placeholder="Mô tả ngắn gọn thông điệp dịch vụ hoặc chương trình khuyến mãi..."
                    className={`w-full rounded-lg border px-3 py-2 focus:outline-hidden ${errorInputClass(Boolean(bannerForm.formState.errors.subtitle))}`}
                  />
                  <FieldError message={bannerForm.formState.errors.subtitle?.message} />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block font-semibold text-[#334155]">
                      Dịp sử dụng / Kho
                      <RequiredMark />
                    </label>
                    <input
                      list="occasion-presets"
                      {...bannerForm.register('occasionTag')}
                      placeholder="Tết Nguyên Đán, Black Friday..."
                      className={`h-9 w-full rounded-lg border px-3 focus:outline-hidden ${errorInputClass(Boolean(bannerForm.formState.errors.occasionTag))}`}
                    />
                    <datalist id="occasion-presets">
                      {OCCASION_PRESETS.map((o) => (
                        <option key={o} value={o} />
                      ))}
                    </datalist>
                    <FieldError message={bannerForm.formState.errors.occasionTag?.message} />
                  </div>

                  <div>
                    <label className="mb-1 block font-semibold text-[#334155]">
                      Thứ tự trượt
                      <RequiredMark />
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={999}
                      {...bannerForm.register('displayOrder', { valueAsNumber: true })}
                      className={`h-9 w-full rounded-lg border px-3 focus:outline-hidden ${errorInputClass(Boolean(bannerForm.formState.errors.displayOrder))}`}
                    />
                    <FieldError message={bannerForm.formState.errors.displayOrder?.message} />
                  </div>
                </div>

                {/* Flexible Image Source: Upload from PC or URL or Built-in Gallery */}
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="font-bold text-[#0F172A]">
                      Ảnh nền Banner (16:9)
                      <RequiredMark />
                    </span>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#0F4C81] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#0B3A63]">
                      <Upload className="h-3.5 w-3.5" />
                      {uploadingBannerImg ? 'Đang nén ảnh...' : 'Tải ảnh từ máy'}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleBannerFilePick}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <input
                    {...bannerForm.register('imageUrl')}
                    placeholder="/banners/banner-highway-express.jpg hoặc https://..."
                    className={`h-9 w-full rounded-lg border bg-white px-3 focus:outline-hidden ${errorInputClass(Boolean(bannerForm.formState.errors.imageUrl))}`}
                  />
                  <FieldError message={bannerForm.formState.errors.imageUrl?.message} />

                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {PRESET_IMAGES.map((p) => (
                      <button
                        key={p.url}
                        type="button"
                        onClick={() =>
                          bannerForm.setValue('imageUrl', p.url, { shouldValidate: true })
                        }
                        className="rounded-full border border-[#CBD5E1] bg-white px-2.5 py-0.5 text-[10px] font-semibold text-[#334155] hover:border-[#F97316]"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>

                  {watchBannerImage && (
                    <div className="mt-2.5 overflow-hidden rounded-lg border border-[#E2E8F0]">
                      <img
                        src={watchBannerImage}
                        alt="Xem trước banner"
                        className="aspect-16/9 w-full object-cover"
                      />
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block font-semibold text-[#334155]">
                      Nhãn nút CTA chính
                      <RequiredMark />
                    </label>
                    <input
                      {...bannerForm.register('ctaLabel')}
                      className="h-9 w-full rounded-lg border border-[#CBD5E1] px-3"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-[#334155]">
                      Link nút CTA chính
                      <RequiredMark />
                    </label>
                    <input
                      {...bannerForm.register('ctaLink')}
                      className="h-9 w-full rounded-lg border border-[#CBD5E1] px-3 font-mono"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-[#334155]">
                      Nhãn nút phụ (tùy chọn)
                    </label>
                    <input
                      {...bannerForm.register('secondaryCtaLabel')}
                      className="h-9 w-full rounded-lg border border-[#CBD5E1] px-3"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-[#334155]">
                      Link nút phụ
                    </label>
                    <input
                      {...bannerForm.register('secondaryCtaLink')}
                      className="h-9 w-full rounded-lg border border-[#CBD5E1] px-3 font-mono"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#FFF7ED] px-3 py-2 font-semibold text-[#9A3412]">
                  <input
                    type="checkbox"
                    {...bannerForm.register('active')}
                    className="h-4 w-4 rounded accent-[#F97316]"
                  />
                  Hiển thị trượt ngay trên Trang chủ (bỏ tích để lưu kho tái sử dụng sau)
                </label>

                <button
                  type="submit"
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#F97316] text-xs font-bold text-white shadow-xs hover:bg-[#EA580C]"
                >
                  <Plus className="h-4 w-4" />
                  {editingBannerId ? 'Lưu cập nhật Banner' : 'Thêm Banner vào hệ thống'}
                </button>
              </form>
            </section>

            {/* RIGHT: Unlimited Banner List + Reusable Occasion Archive */}
            <section className="space-y-4 xl:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      ['ALL', 'Tất cả'],
                      ['ACTIVE', 'Đang trượt Trang chủ'],
                      ['ARCHIVED', 'Kho lưu trữ (Tái sử dụng)'],
                    ] as const
                  ).map(([k, label]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setStatusFilter(k)}
                      className={`rounded-full px-3 py-1.5 text-xs font-bold ${
                        statusFilter === k
                          ? 'bg-[#0F4C81] text-white'
                          : 'bg-slate-100 text-[#475569]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <select
                  aria-label="Lọc theo dịp"
                  value={occasionFilter}
                  onChange={(e) => setOccasionFilter(e.target.value)}
                  className="h-9 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#0F172A]"
                >
                  {occasions.map((o) => (
                    <option key={o} value={o}>
                      {o === 'ALL' ? 'Mọi dịp sử dụng' : `Dịp: ${o}`}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-3">
                {filteredBanners.map((b) => (
                  <div
                    key={b.id}
                    className={`flex flex-col gap-4 rounded-2xl border bg-white p-4 shadow-xs sm:flex-row ${
                      b.active
                        ? 'border-[#E2E8F0]'
                        : 'border-dashed border-[#CBD5E1] bg-slate-50/70'
                    }`}
                  >
                    <div className="relative aspect-16/9 w-full shrink-0 overflow-hidden rounded-xl bg-slate-100 sm:w-52">
                      <img
                        src={b.imageUrl}
                        alt={b.title}
                        className="h-full w-full object-cover"
                      />
                      <span
                        className={`absolute top-2 left-2 rounded-full px-2.5 py-0.5 text-[10px] font-bold text-white ${
                          b.active ? 'bg-emerald-600' : 'bg-slate-600'
                        }`}
                      >
                        {b.active ? `Slide #${b.displayOrder}` : 'Lưu kho'}
                      </span>
                    </div>

                    <div className="flex flex-1 flex-col justify-between">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[10px] font-bold text-[#0F4C81]">
                            <Sparkles className="h-3 w-3" />
                            {b.occasionTag}
                          </span>
                          <span className="text-[11px] text-[#64748B]">
                            CTA: {b.ctaLabel} ({b.ctaLink})
                          </span>
                        </div>
                        <h3 className="mt-1.5 text-sm font-bold text-[#0F172A]">
                          {b.title}
                        </h3>
                        <p className="mt-1 line-clamp-2 text-xs text-[#475569]">
                          {b.subtitle}
                        </p>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#F1F5F9] pt-2.5 text-[11px]">
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await toggleHeroBanner(b.id);
                            if (res.ok) {
                              setFeedback({
                                tone: 'ok',
                                text: res.data?.active
                                  ? `Đã bật "${b.title}" trượt lại trên Trang chủ.`
                                  : `Đã đưa "${b.title}" vào kho lưu trữ để dùng cho dịp sau.`,
                              });
                            }
                          }}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-bold ${
                            b.active
                              ? 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                              : 'bg-emerald-600 text-white hover:bg-emerald-700'
                          }`}
                        >
                          {b.active ? (
                            <>
                              <EyeOff className="h-3.5 w-3.5" /> Lưu kho (Ẩn)
                            </>
                          ) : (
                            <>
                              <Eye className="h-3.5 w-3.5" /> Kích hoạt lại
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleEditBanner(b)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 font-semibold text-[#334155] hover:bg-slate-50"
                        >
                          <Pencil className="h-3 w-3" /> Sửa
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDuplicateBanner(b)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 font-semibold text-[#0F4C81] hover:bg-blue-50"
                        >
                          <Copy className="h-3 w-3" /> Dùng lại dịp mới
                        </button>

                        <button
                          type="button"
                          onClick={() => deleteHeroBanner(b.id)}
                          aria-label={`Xóa banner ${b.title}`}
                          className="ml-auto inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-semibold text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Xóa
                        </button>
                      </div>
                    </div>
                  </div>
                ))}

                {filteredBanners.length === 0 && (
                  <div className="rounded-2xl border border-[#E2E8F0] bg-white p-10 text-center text-xs text-[#64748B]">
                    <Archive className="mx-auto mb-2 h-6 w-6 text-slate-400" />
                    Không có banner nào khớp bộ lọc hiện tại.
                  </div>
                )}
              </div>
            </section>
          </div>
        )}

        {tab === 'NEWS' && (
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            {/* Add / Edit News Form */}
            <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs xl:col-span-5">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A]">
                  <Newspaper className="h-4 w-4 text-[#0F4C81]" />
                  {editingNewsId ? 'Chỉnh sửa bài viết' : 'Đăng bài Tin tức / Ưu đãi mới'}
                </h2>
                {editingNewsId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingNewsId(null);
                      newsForm.reset();
                    }}
                    className="text-xs font-semibold text-[#64748B]"
                  >
                    Hủy sửa
                  </button>
                )}
              </div>

              <form noValidate onSubmit={onSaveNews} className="mt-4 space-y-3.5 text-xs">
                <div>
                  <label className="mb-1 block font-semibold text-[#334155]">
                    Tiêu đề bài viết
                    <RequiredMark />
                  </label>
                  <input
                    {...newsForm.register('title')}
                    className={`h-9 w-full rounded-lg border px-3 ${errorInputClass(Boolean(newsForm.formState.errors.title))}`}
                  />
                  <FieldError message={newsForm.formState.errors.title?.message} />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block font-semibold text-[#334155]">
                      Chuyên mục
                      <RequiredMark />
                    </label>
                    <select
                      {...newsForm.register('category')}
                      className="h-9 w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5"
                    >
                      {NEWS_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-[#334155]">
                      Ngày hiển thị (dd/MM/yyyy)
                    </label>
                    <input
                      {...newsForm.register('publishedDate')}
                      placeholder="22/12/2026"
                      className="h-9 w-full rounded-lg border border-[#CBD5E1] px-3"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-[#334155]">
                    Tóm tắt ngắn
                    <RequiredMark />
                  </label>
                  <textarea
                    rows={2}
                    {...newsForm.register('summary')}
                    className={`w-full rounded-lg border px-3 py-2 ${errorInputClass(Boolean(newsForm.formState.errors.summary))}`}
                  />
                  <FieldError message={newsForm.formState.errors.summary?.message} />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-[#334155]">
                    Nội dung chi tiết
                    <RequiredMark />
                  </label>
                  <textarea
                    rows={5}
                    {...newsForm.register('content')}
                    className={`w-full rounded-lg border px-3 py-2 ${errorInputClass(Boolean(newsForm.formState.errors.content))}`}
                  />
                  <FieldError message={newsForm.formState.errors.content?.message} />
                </div>

                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="font-bold text-[#0F172A]">Ảnh minh họa *</span>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#0F4C81] px-3 py-1 text-[11px] font-bold text-white">
                      <Upload className="h-3.5 w-3.5" />
                      {uploadingNewsImg ? 'Đang xử lý...' : 'Tải ảnh từ máy'}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleNewsFilePick}
                        className="hidden"
                      />
                    </label>
                  </div>
                  <input
                    {...newsForm.register('thumbnailUrl')}
                    className="h-9 w-full rounded-lg border border-[#CBD5E1] bg-white px-3"
                  />
                  {watchNewsThumb && (
                    <img
                      src={watchNewsThumb}
                      alt="Thumbnail bài viết"
                      referrerPolicy="no-referrer"
                      className="mt-2 aspect-16/9 w-full rounded-lg object-cover"
                    />
                  )}
                </div>

                <div className="flex flex-wrap gap-4">
                  <label className="flex items-center gap-2 font-semibold text-[#0F172A]">
                    <input
                      type="checkbox"
                      {...newsForm.register('featured')}
                      className="h-4 w-4 accent-[#F97316]"
                    />
                    Ghim tin nổi bật bên trái
                  </label>
                  <label className="flex items-center gap-2 font-semibold text-[#0F172A]">
                    <input
                      type="checkbox"
                      {...newsForm.register('active')}
                      className="h-4 w-4 accent-[#0F4C81]"
                    />
                    Hiển thị công khai
                  </label>
                </div>

                <button
                  type="submit"
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#F97316] text-xs font-bold text-white hover:bg-[#EA580C]"
                >
                  <Plus className="h-4 w-4" />
                  {editingNewsId ? 'Lưu cập nhật bài viết' : 'Đăng bài viết ngay'}
                </button>
              </form>
            </section>

            {/* News Article List */}
            <section className="space-y-3 xl:col-span-7">
              {state.newsArticles.map((n) => (
                <div
                  key={n.id}
                  className="flex flex-col gap-4 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs sm:flex-row"
                >
                  <img
                    src={n.thumbnailUrl}
                    alt={n.title}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      const img = e.currentTarget;
                      if (!img.dataset.fallbackApplied) {
                        img.dataset.fallbackApplied = '1';
                        img.src = '/banners/banner-highway-express.jpg';
                      }
                    }}
                    className="aspect-16/9 w-full shrink-0 rounded-xl object-cover sm:w-48"
                  />
                  <div className="flex flex-1 flex-col justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <ToneBadge tone="navy">{n.category}</ToneBadge>
                        {n.featured && <ToneBadge tone="orange">Tin chính (Lớn)</ToneBadge>}
                        <span className="text-[#64748B]">{n.publishedDate}</span>
                      </div>
                      <h3 className="mt-1.5 text-sm font-bold text-[#0F172A]">
                        {n.title}
                      </h3>
                      <p className="mt-1 line-clamp-2 text-xs text-[#475569]">
                        {n.summary}
                      </p>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#F1F5F9] pt-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() => toggleNewsArticle(n.id)}
                        className={`rounded-lg px-2.5 py-1 font-bold ${
                          n.active
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-[#64748B]'
                        }`}
                      >
                        {n.active ? 'Đang hiển thị' : 'Đang ẩn'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEditNews(n)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] px-2.5 py-1 font-semibold text-[#334155]"
                      >
                        <Pencil className="h-3 w-3" /> Sửa
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteNewsArticle(n.id)}
                        className="ml-auto inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Xóa
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </section>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
