import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { useAppTheme } from '../../context/ThemeContext';
import { generateBarcodeBars, generateQrMatrix } from '../../utils/qr';

export interface SvgQrBarcodeProps {
  code: string;
  qrSize?: number;
  showBarcode?: boolean;
  caption?: string;
}

export function SvgQrBarcode({
  code,
  qrSize = 116,
  showBarcode = true,
  caption,
}: SvgQrBarcodeProps) {
  const { colors } = useAppTheme();

  const matrix = useMemo(() => generateQrMatrix(code), [code]);
  const bars = useMemo(() => generateBarcodeBars(code), [code]);

  const moduleCount = matrix.length || 21;
  const barcodeWidth = bars.length > 0 ? Math.max(180, bars[bars.length - 1].x + 8) : 180;

  return (
    <View style={[styles.wrapper, { borderColor: colors.border, backgroundColor: colors.card }]}>
      <View style={styles.qrWhiteBox}>
        <Svg
          testID="svg-qr-code"
          width={qrSize}
          height={qrSize}
          viewBox={`-4 -4 ${moduleCount + 8} ${moduleCount + 8}`}
        >
          <Rect x={-4} y={-4} width={moduleCount + 8} height={moduleCount + 8} fill="#FFFFFF" />
          {matrix.map((row, r) =>
            row.map((cell, c) =>
              cell ? <Rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#0F172A" /> : null,
            ),
          )}
        </Svg>
      </View>

      {showBarcode ? (
        <View style={styles.barcodeWhiteBox}>
          <Svg
            testID="svg-1d-barcode"
            width={Math.min(240, barcodeWidth)}
            height={36}
            viewBox={`0 0 ${barcodeWidth} 36`}
          >
            <Rect x={0} y={0} width={barcodeWidth} height={36} fill="#FFFFFF" />
            {bars.map((b, idx) => (
              <Rect key={idx} x={b.x} y={2} width={b.w} height={32} fill="#0F172A" />
            ))}
          </Svg>
        </View>
      ) : null}

      <Text style={[styles.codeText, { color: colors.textPrimary }]}>{code}</Text>
      {caption ? <Text style={[styles.caption, { color: colors.textMuted }]}>{caption}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
  },
  qrWhiteBox: {
    backgroundColor: '#FFFFFF',
    padding: 8,
    borderRadius: 8,
  },
  barcodeWhiteBox: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    marginTop: 8,
  },
  codeText: {
    fontSize: 13,
    fontWeight: '800',
    marginTop: 6,
    letterSpacing: 0.4,
  },
  caption: {
    fontSize: 11,
    marginTop: 2,
  },
});
