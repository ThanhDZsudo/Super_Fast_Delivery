# Page Design Override: Hub Network Map (`hub-network-map`)

> Overrides `design-system/omnilogix/MASTER.md` for `/mang-luoi-buu-cuc` (and `/` map view), combining SRS v2.0 branding with the GHN-style floating Vietnam map locator.

## Brand & Semantic Tokens (SRS v2.0 + WCAG Contrast)

| Role | Value | Usage |
| --- | --- | --- |
| Brand Primary | `#0F4C81` | Top header, active nav pill, hub/brand accents |
| Brand Accent / CTA | `#F97316` | Map pins, cluster badges, clear-filter action, active border |
| Accessible Accent Text | `#C2410C` | Small link text (`Chỉ đường`, `Xoá bộ lọc`) on white/cream (`>= 4.5:1`) |
| Active Card Fill | `#FFF7F3` | Selected branch card background |
| Active Chip Fill | `#FFF1EB` | Active chip / badge tint |
| Cluster Halo | `rgba(249, 115, 22, 0.25)` | Outer halo around orange cluster circles |
| Geolocation Dot | `#0F62FE` | User GPS marker (`3px` white border + `rgba(15,98,254,0.2)` halo) |
| Map Canvas Fallback | `#E5E3DF` | Neutral tile load background |
| Ink Primary | `#18181B` | Titles, branch names |
| Ink Secondary | `#52525B` | Addresses, body text |
| Ink Muted | `#71717A` | Working hours, subtle metadata |
| Border Default | `#E4E4E7` | Cards, inputs, dividers |
| Border Control | `#D4D4D8` | Pill buttons (`Vị trí của tôi`) |

## Typography

- **Primary Font:** `Inter` (`400`, `500`, `600`, `700`, Vietnamese subset)
- **Monospace Font:** `JetBrains Mono` (coordinates / distance codes when needed)

## Map Architecture & Vietnam-Only Rules

1. **Full-Bleed Map + Floating Overlay Panel:**
   - Desktop: full-viewport map container (`calc(100vh - 56px)`), floating card panel (`top: 16px`, `left: 16px`, `bottom: 16px`, `width: 380px`, `border-radius: 12px`, `box-shadow: 0 8px 28px rgba(16,24,40,0.16)`).
   - Mobile (`<= 767px`): bottom sheet (`inset: auto 8px 8px`, `max-height: 56%`, `border-radius: 12px`).
2. **Vietnam-Only Scope & Sovereignty:**
   - Hard map bounds (`maxBounds`) locked strictly to Vietnam (`lng: 101.2..118.2`, `lat: 6.8..24.2`), `minZoom: 5`.
   - Hide foreign country/city labels; softly mute land outside Vietnam's border while preserving crisp Vietnam streets, rivers, and provinces.
   - Explicit Vietnamese sovereignty & sea labels: `Việt Nam`, `Biển Đông`, `Vịnh Bắc Bộ`, `Vịnh Thái Lan`, `Quần đảo Hoàng Sa (Việt Nam)`, `Quần đảo Trường Sa (Việt Nam)`, plus named Hoàng Sa, Trường Sa, and coastal islands.
3. **Interactive Controls (matching GHN reference):**
   - Search input (`40px`, accent-insensitive Vietnamese search on name + address, clear button).
   - Cascading 2-column filters: `Tỉnh/Thành phố` (`Tất cả tỉnh/thành`, 34 đơn vị: 9 TP TW + 25 Tỉnh) + `Phường/Xã / Khu vực` (`Tất cả phường/xã / khu vực`, bỏ cấp huyện).
   - `Vị trí của tôi` pill (`36px`, checks `navigator.geolocation`, validates Vietnam bbox `8..24, 102..110`, sorts nearest 10 hubs with distance pills).
   - Live counter (`{count} bưu cục` + optional `· {province}`) + `Xoá bộ lọc`.
   - Branch cards (2-line title clamp, address, hours `08:00 – 18:00 (Thứ Hai – Chủ Nhật)`, dashed divider + `Chỉ đường` link to Google Maps).
   - Map interactions: orange clusters with count, orange SVG teardrop pins (`opacity: 0.45` when filtered out, `scale(1.25)` when active), smooth `flyTo` / `fitBounds`, clean white popup with `×` close + `Chỉ đường`.
