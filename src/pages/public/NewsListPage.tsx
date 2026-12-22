import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight, Clock, Globe2, Newspaper, Search } from 'lucide-react';
import { PublicLayout } from '../../layouts/PublicLayout';
import { useOmniLogiXStore } from '../../store/OmniLogiXContext';
import type { NewsArticle } from '../../types/domain';

type SourceFilter = 'ALL' | 'GOV' | 'VLR' | 'INTERNAL';

function detectNewsSource(article: NewsArticle): {
  key: Exclude<SourceFilter, 'ALL'>;
  label: string;
} {
  if (
    article.id.startsWith('news-gov-') ||
    article.content.includes('logistics.gov.vn')
  ) {
    return { key: 'GOV', label: 'logistics.gov.vn' };
  }
  if (
    article.id.startsWith('news-vlr-') ||
    article.content.includes('vlr.vn')
  ) {
    return { key: 'VLR', label: 'vlr.vn' };
  }
  return { key: 'INTERNAL', label: 'Super Fast Delivery' };
}

const PAGE_SIZE = 12;

export function NewsListPage() {
  const { state } = useOmniLogiXStore();
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [selectedSource, setSelectedSource] = useState<SourceFilter>('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const published = useMemo(
    () => state.newsArticles.filter((n) => n.active),
    [state.newsArticles],
  );

  const categories = useMemo(
    () => ['ALL', ...Array.from(new Set(published.map((n) => n.category)))],
    [published],
  );

  const sourceCounts = useMemo(() => {
    const counts = { ALL: published.length, GOV: 0, VLR: 0, INTERNAL: 0 };
    for (const item of published) {
      counts[detectNewsSource(item).key] += 1;
    }
    return counts;
  }, [published]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return published.filter((n) => {
      if (selectedCategory !== 'ALL' && n.category !== selectedCategory) {
        return false;
      }
      if (selectedSource !== 'ALL' && detectNewsSource(n).key !== selectedSource) {
        return false;
      }
      if (
        q &&
        !n.title.toLowerCase().includes(q) &&
        !n.summary.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [published, selectedCategory, selectedSource, search]);

  useEffect(() => {
    setPage(1);
  }, [selectedCategory, selectedSource, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(
    () => filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filtered, safePage],
  );

  return (
    <PublicLayout>
      <section className="bg-gradient-to-br from-[#0F4C81] to-[#0B3A63] px-6 py-10 text-white">
        <div className="mx-auto max-w-[1320px]">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold tracking-wide uppercase">
            <Newspaper className="h-3.5 w-3.5 text-[#FDBA74]" />
            Tin tức &amp; Ưu đãi Logistics
          </span>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight">
            Bản tin Vận tải Đường bộ &amp; Thị trường Logistics Việt Nam
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-200">
            Tổng hợp tin tức từ Super Fast Delivery, Cổng TTĐT Logistics Việt Nam
            (logistics.gov.vn) và Tạp chí Vietnam Logistics Review (vlr.vn).
          </p>
        </div>
      </section>

      <main className="mx-auto max-w-[1320px] space-y-6 px-6 py-8">
        <div className="space-y-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  ['ALL', `Tất cả nguồn (${sourceCounts.ALL})`],
                  ['GOV', `logistics.gov.vn (${sourceCounts.GOV})`],
                  ['VLR', `vlr.vn (${sourceCounts.VLR})`],
                  ['INTERNAL', `Super Fast Delivery (${sourceCounts.INTERNAL})`],
                ] as const
              ).map(([srcKey, label]) => (
                <button
                  key={srcKey}
                  type="button"
                  onClick={() => setSelectedSource(srcKey)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                    selectedSource === srcKey
                      ? 'bg-[#F97316] text-white'
                      : 'border border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:bg-slate-100'
                  }`}
                >
                  <Globe2 className="h-3.5 w-3.5" />
                  {label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#64748B]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm tin tức hoặc ưu đãi..."
                className="h-9 w-full rounded-lg border border-[#CBD5E1] bg-white pr-3 pl-9 text-xs text-[#0F172A] focus:border-[#0F4C81] focus:outline-hidden"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F1F5F9] pt-3">
            <div className="flex flex-wrap items-center gap-2">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`rounded-full px-3.5 py-1 text-xs font-bold transition ${
                    selectedCategory === cat
                      ? 'bg-[#0F4C81] text-white'
                      : 'bg-slate-100 text-[#475569] hover:bg-slate-200'
                  }`}
                >
                  {cat === 'ALL' ? 'Tất cả chuyên mục' : cat}
                </button>
              ))}
            </div>
            <span className="text-xs font-semibold text-[#64748B]">
              {filtered.length} bài viết phù hợp
            </span>
          </div>
        </div>

        {paginated.length === 0 ? (
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-12 text-center text-sm text-[#64748B]">
            Chưa có bài viết nào phù hợp từ khóa hiện tại.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {paginated.map((item) => {
              const source = detectNewsSource(item);
              return (
                <Link
                  key={item.id}
                  to={`/tin-tuc/${item.slug}`}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xs transition hover:-translate-y-0.5 hover:border-[#FDBA74] hover:shadow-md"
                >
                  <div className="relative aspect-16/9 w-full overflow-hidden bg-slate-100">
                    <img
                      src={item.thumbnailUrl}
                      alt={item.title}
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
                    <span className="absolute top-3 left-3 rounded-full bg-[#0B3A63]/90 px-3 py-1 text-[10px] font-bold text-white">
                      {item.category}
                    </span>
                    <span className="absolute top-3 right-3 rounded-full bg-white/95 px-2.5 py-0.5 text-[10px] font-bold text-[#0F4C81] shadow-xs">
                      {source.label}
                    </span>
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex items-center gap-1.5 text-xs text-[#64748B]">
                      <Clock className="h-3.5 w-3.5" />
                      <span>{item.publishedDate}</span>
                    </div>
                    <h2 className="mt-2 line-clamp-2 text-base leading-snug font-bold text-[#0F172A] group-hover:text-[#0F4C81]">
                      {item.title}
                    </h2>
                    <p className="mt-2 line-clamp-3 flex-1 text-xs leading-relaxed text-[#475569]">
                      {item.summary}
                    </p>
                    <div className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[#EA580C]">
                      Đọc chi tiết
                      <ArrowRight className="h-3.5 w-3.5" />
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-2 pt-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => {
                setPage((p) => Math.max(1, p - 1));
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="inline-flex h-9 items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#334155] hover:bg-slate-50 disabled:opacity-45"
            >
              <ChevronLeft className="h-4 w-4" />
              Trước
            </button>

            {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => {
                  setPage(p);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`h-9 w-9 rounded-lg text-xs font-bold transition ${
                  safePage === p
                    ? 'bg-[#0F4C81] text-white'
                    : 'border border-[#CBD5E1] bg-white text-[#334155] hover:bg-slate-50'
                }`}
              >
                {p}
              </button>
            ))}

            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => {
                setPage((p) => Math.min(totalPages, p + 1));
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="inline-flex h-9 items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#334155] hover:bg-slate-50 disabled:opacity-45"
            >
              Sau
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </main>
    </PublicLayout>
  );
}
