import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Pause, Play, Sparkles } from 'lucide-react';
import type { HeroBanner } from '../../types/domain';

interface HeroBannerCarouselProps {
  banners: HeroBanner[];
  children?: React.ReactNode;
}

export function HeroBannerCarousel({
  banners,
  children,
}: HeroBannerCarouselProps) {
  const slides = banners.length > 0 ? banners : [];
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const safeIndex = slides.length > 0 ? activeIndex % slides.length : 0;

  useEffect(() => {
    if (slides.length <= 1 || paused) return;
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [slides.length, paused]);

  const goPrev = () => {
    if (slides.length <= 1) return;
    setActiveIndex((prev) => (prev - 1 + slides.length) % slides.length);
  };

  const goNext = () => {
    if (slides.length <= 1) return;
    setActiveIndex((prev) => (prev + 1) % slides.length);
  };

  return (
    <section
      aria-label="Banner nổi bật Super Fast Delivery"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="relative overflow-hidden bg-[#0B3A63] text-white"
    >
      {/* Full-bleed Sliding Background Track */}
      <div className="relative h-[460px] w-full overflow-hidden md:h-[500px]">
        <div
          className="flex h-full w-full transition-transform duration-700 ease-out"
          style={{ transform: `translateX(-${safeIndex * 100}%)` }}
        >
          {slides.map((slide) => (
            <div
              key={slide.id}
              className="relative h-full w-full shrink-0 overflow-hidden"
            >
              <img
                src={slide.imageUrl}
                alt={slide.title}
                className="h-full w-full object-cover object-center"
                loading="eager"
              />
              {/* Deep navy legibility scrim inspired by Image 1 */}
              <div className="absolute inset-0 bg-gradient-to-b from-[#071D34]/75 via-[#0B3A63]/65 to-[#071D34]/85" />

              <div className="absolute inset-0 mx-auto flex max-w-[1320px] flex-col items-center justify-center px-12 pb-20 text-center">
                <span className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/15 px-3.5 py-1 text-[11px] font-bold tracking-wider uppercase backdrop-blur-xs">
                  <Sparkles className="h-3.5 w-3.5 text-[#FDBA74]" />
                  {slide.occasionTag}
                </span>

                <h1 className="max-w-4xl text-3xl leading-tight font-extrabold tracking-tight text-white drop-shadow-sm md:text-5xl">
                  {slide.title}
                </h1>

                <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-100 md:text-base">
                  {slide.subtitle}
                </p>

                {/* Pill CTA Buttons matching Image 1 */}
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <Link
                    to={slide.ctaLink}
                    className="inline-flex h-10 items-center rounded-full bg-[#F97316] px-6 text-xs font-bold tracking-wider text-white uppercase shadow-md transition hover:bg-[#EA580C]"
                  >
                    {slide.ctaLabel}
                  </Link>
                  {slide.secondaryCtaLabel && slide.secondaryCtaLink && (
                    <Link
                      to={slide.secondaryCtaLink}
                      className="inline-flex h-10 items-center rounded-full border border-white/35 bg-[#0B3A63]/80 px-6 text-xs font-bold tracking-wider text-white uppercase backdrop-blur-xs transition hover:bg-[#0F4C81]"
                    >
                      {slide.secondaryCtaLabel}
                    </Link>
                  )}
                  <a
                    href="#tra-cuu-nhanh"
                    className="inline-flex h-10 items-center rounded-full border border-white/35 bg-[#0B3A63]/80 px-6 text-xs font-bold tracking-wider text-white uppercase backdrop-blur-xs transition hover:bg-[#0F4C81]"
                  >
                    Tìm bưu cục
                  </a>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Left / Right Slide Arrows */}
        {slides.length > 1 && (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Banner trước"
              className="absolute top-1/2 left-4 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-[#0B3A63]/65 text-white backdrop-blur-xs transition hover:bg-[#F97316]"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Banner tiếp theo"
              className="absolute top-1/2 right-4 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-[#0B3A63]/65 text-white backdrop-blur-xs transition hover:bg-[#F97316]"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </>
        )}

        {/* Waybill Search Strip anchored cleanly at lower hero */}
        {children && (
          <div className="absolute right-0 bottom-11 left-0 z-10 mx-auto max-w-4xl px-6">
            {children}
          </div>
        )}

        {/* Bottom Indicator Dots + Counter */}
        {slides.length > 1 && (
          <div className="absolute right-0 bottom-3 left-0 z-10 flex items-center justify-center gap-2">
            {slides.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                aria-label={`Chuyển tới slide ${idx + 1}: ${s.title}`}
                onClick={() => setActiveIndex(idx)}
                className={`h-2 rounded-full transition-all ${
                  idx === safeIndex
                    ? 'w-7 bg-[#F97316]'
                    : 'w-2 bg-white/55 hover:bg-white'
                }`}
              />
            ))}
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              aria-label={paused ? 'Tiếp tục trượt banner' : 'Tạm dừng trượt banner'}
              className="ml-2 inline-flex h-5 w-5 items-center justify-center rounded-full bg-white/20 text-white hover:bg-white/35"
            >
              {paused ? (
                <Play className="h-2.5 w-2.5" />
              ) : (
                <Pause className="h-2.5 w-2.5" />
              )}
            </button>
            <span className="ml-1 text-[11px] font-semibold text-white/80 tabular-nums">
              {safeIndex + 1}/{slides.length}
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
