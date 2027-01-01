import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Polyline, Rect, Text as SvgText } from 'react-native-svg';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { useAppTheme } from '../../context/ThemeContext';
import type { Hub, RoutePoint } from '../../domain/types';
import { buildCorridorMapHtml, buildHubMapHtml } from './mapHtmlBuilder';

export interface RoadMapWebViewProps {
  mode: 'hubs' | 'corridor';
  height?: number;
  hubs?: Hub[];
  selectedHubId?: string | null;
  onSelectHub?: (hubId: string) => void;
  userLat?: number | null;
  userLng?: number | null;
  originPoint?: RoutePoint;
  destPoint?: RoutePoint;
  originName?: string;
  destName?: string;
  polyline?: RoutePoint[];
  markerLabel?: string;
  fallbackOnly?: boolean;
}

const MIN_LNG = 102.0;
const MAX_LNG = 117.5;
const MIN_LAT = 8.2;
const MAX_LAT = 23.6;

function projectPoint(lng: number, lat: number, width: number, height: number): [number, number] {
  const x = ((lng - MIN_LNG) / (MAX_LNG - MIN_LNG)) * (width - 28) + 14;
  const y = height - (((lat - MIN_LAT) / (MAX_LAT - MIN_LAT)) * (height - 28) + 14);
  return [x, y];
}

export function RoadMapWebView({
  mode,
  height = 280,
  hubs = [],
  selectedHubId = null,
  onSelectHub,
  userLat = null,
  userLng = null,
  originPoint = [105.8542, 21.0285],
  destPoint = [106.7009, 10.7769],
  originName = 'Hà Nội',
  destName = 'TP. Hồ Chí Minh',
  polyline = [],
  markerLabel,
  fallbackOnly = false,
}: RoadMapWebViewProps) {
  const { isDark, colors } = useAppTheme();
  const [useSvgFallback, setUseSvgFallback] = useState(fallbackOnly);

  const html = useMemo(() => {
    if (mode === 'hubs') {
      return buildHubMapHtml({ isDark, hubs, selectedHubId, userLat, userLng });
    }
    return buildCorridorMapHtml({
      isDark,
      originPoint,
      destPoint,
      originName,
      destName,
      polyline,
      markerLabel,
    });
  }, [
    mode,
    isDark,
    hubs,
    selectedHubId,
    userLat,
    userLng,
    originPoint,
    destPoint,
    originName,
    destName,
    polyline,
    markerLabel,
  ]);

  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const payload = JSON.parse(event.nativeEvent.data) as { type?: string; hubId?: string };
      if (payload.type === 'MAP_LOAD_ERROR') {
        setUseSvgFallback(true);
        return;
      }
      if (payload.type === 'SELECT_HUB' && payload.hubId && onSelectHub) {
        onSelectHub(payload.hubId);
      }
    } catch {
      // ignore non-json postMessage
    }
  };

  const svgWidth = 340;
  const svgHeight = Math.max(200, height);
  const routeCoords = polyline.length >= 2 ? polyline : [originPoint, destPoint];
  const polylineString = routeCoords
    .map(([lng, lat]) => projectPoint(lng, lat, svgWidth, svgHeight).join(','))
    .join(' ');
  const [ox, oy] = projectPoint(originPoint[0], originPoint[1], svgWidth, svgHeight);
  const [dx, dy] = projectPoint(destPoint[0], destPoint[1], svgWidth, svgHeight);
  const [hsX, hsY] = projectPoint(111.61, 16.53, svgWidth, svgHeight);
  const [tsX, tsY] = projectPoint(115.83, 10.72, svgWidth, svgHeight);

  return (
    <View style={[styles.frame, { height, borderColor: colors.border, backgroundColor: isDark ? '#0b1526' : '#E2E8F0' }]}>
      {useSvgFallback ? (
        <View style={styles.svgContainer} testID="road-map-svg-fallback">
          <Svg width="100%" height={height} viewBox={`0 0 ${svgWidth} ${svgHeight}`}>
            <Rect
              x={0}
              y={0}
              width={svgWidth}
              height={svgHeight}
              fill={isDark ? '#0b1526' : '#EFF6FF'}
            />
            {mode === 'corridor' ? (
              <>
                <Polyline
                  points={polylineString}
                  fill="none"
                  stroke={colors.brandOrange}
                  strokeWidth={3.5}
                  strokeLinejoin="round"
                />
                <Circle cx={ox} cy={oy} r={6} fill="#0F4C81" stroke="#FFFFFF" strokeWidth={2} />
                <SvgText x={ox + 8} y={oy + 4} fill={colors.textPrimary} fontSize={10} fontWeight="bold">
                  {originName}
                </SvgText>
                <Circle cx={dx} cy={dy} r={6} fill="#F97316" stroke="#FFFFFF" strokeWidth={2} />
                <SvgText x={dx + 8} y={dy + 4} fill={colors.textPrimary} fontSize={10} fontWeight="bold">
                  {destName}
                </SvgText>
              </>
            ) : (
              hubs.map((h) => {
                const [hx, hy] = projectPoint(h.lng, h.lat, svgWidth, svgHeight);
                const selected = h.id === selectedHubId;
                return (
                  <Circle
                    key={h.id}
                    cx={hx}
                    cy={hy}
                    r={selected ? 5.5 : h.hubType === 'PROVINCIAL_HUB' ? 3.8 : 2.6}
                    fill={selected ? '#F97316' : h.hubType === 'PROVINCIAL_HUB' ? '#0F4C81' : '#0EA5E9'}
                    onPress={() => onSelectHub?.(h.id)}
                  />
                );
              })
            )}
            <Circle cx={hsX} cy={hsY} r={3} fill="#EF4444" />
            <SvgText x={hsX - 24} y={hsY - 6} fill={colors.dangerText} fontSize={8.5} fontWeight="bold">
              Hoàng Sa
            </SvgText>
            <Circle cx={tsX} cy={tsY} r={3} fill="#EF4444" />
            <SvgText x={tsX - 26} y={tsY - 6} fill={colors.dangerText} fontSize={8.5} fontWeight="bold">
              Trường Sa
            </SvgText>
          </Svg>
        </View>
      ) : (
        <WebView
          testID="road-map-webview"
          originWhitelist={['*']}
          source={{ html }}
          javaScriptEnabled
          domStorageEnabled
          onMessage={handleMessage}
          onError={() => setUseSvgFallback(true)}
          style={styles.webview}
        />
      )}

      {!fallbackOnly ? (
        <Pressable
          testID="toggle-map-renderer"
          onPress={() => setUseSvgFallback((v) => !v)}
          style={[
            styles.modeToggle,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.modeToggleText, { color: colors.textSecondary }]}>
            {useSvgFallback ? 'Google Maps' : 'Bản đồ SVG'}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    width: '100%',
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  webview: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  svgContainer: {
    flex: 1,
  },
  modeToggle: {
    position: 'absolute',
    top: 10,
    left: 10,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  modeToggleText: {
    fontSize: 11,
    fontWeight: '700',
  },
});
