import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Clock, Newspaper, Search } from 'lucide-react';
import { PublicLayout } from '../../layouts/PublicLayout';
import { useOmniLogiXStore } from '../../store/OmniLogiXContext';

export function NewsListPage() {
  const { state } = useOmniLogiXStore();
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [search, setSearch] = useState('');

  const published = useMemo(
    () => state.newsArticles.filter((n) => n.active),
    [state.newsArticles],
  );

  const categories = useMemo(
    () => ['ALL', ...Array.from(new Set(published.map((n) => n.category)))],
    [published],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return published.filter((n) => {
      if (selectedCategory !== 'ALL' && n.category !== selectedCategory) {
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
  }, [published, selectedCategory, search]);

  return (
    <PublicLayout>
      <section className="bg-gradient-to-br from-[#0F4C81] to-[#0B3A63] px-6 py-10 text-white">
        <div className="mx-auto max-w-[1320px]">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold tracking-wide uppercase">
            <Newspaper className="h-3.5 w-3.5 text-[#FDBA74]" />
            Tin tức &amp; Ưu đãi Logistics
          </span>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight">
            Bản tin Vận tải Đường bộ &amp; Ưu đãi Super Fast Delivery
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-200">
            Cập nhật lịch vận hành Lễ/Tết, chính sách chiết khấu Shop TMĐT – B2B,
            tuyến cao tốc Bắc – Nam và hướng dẫn đóng gói an toàn 63 Tỉnh/TP.
          </p>
        </div>
      </section>

      <main className="mx-auto max-w-[1320px] space-y-6 px-6 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
          <div className="flex flex-wrap items-center gap-2">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
                  selectedCategory === cat
                    ? 'bg-[#0F4C81] text-white'
                    : 'bg-slate-100 text-[#475569] hover:bg-slate-200'
                }`}
              >
                {cat === 'ALL' ? 'Tất cả chuyên mục' : cat}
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

        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-12 text-center text-sm text-[#64748B]">
            Chưa có bài viết nào phù hợp từ khóa hiện tại.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((item) => (
              <Link
                key={item.id}
                to={`/tin-tuc/${item.slug}`}
                className="group flex flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xs transition hover:-translate-y-0.5 hover:border-[#FDBA74] hover:shadow-md"
              >
                <div className="relative aspect-16/9 w-full overflow-hidden bg-slate-100">
                  <img
                    src={item.thumbnailUrl}
                    alt={item.title}
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                  <span className="absolute top-3 left-3 rounded-full bg-[#0B3A63]/90 px-3 py-1 text-[10px] font-bold text-white">
                    {item.category}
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
            ))}
          </div>
        )}
      </main>
    </PublicLayout>
  );
}
