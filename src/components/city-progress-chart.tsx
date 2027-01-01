'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
} from 'recharts';
import styles from './city-progress-chart.module.css';

export interface CityProgressItem {
  city: string;
  total: number;
  surveyed: number;
}

type SortMode = 'total' | 'rate' | 'geo';

const NORTH_TO_SOUTH_ORDER: Record<string, number> = {
  '基隆市': 1,
  '台北市': 2, '臺北市': 2,
  '新北市': 3,
  '桃園市': 4,
  '新竹市': 5,
  '新竹縣': 6,
  '苗栗縣': 7,
  '台中市': 8, '臺中市': 8,
  '彰化縣': 9,
  '南投縣': 10,
  '雲林縣': 11,
  '嘉義市': 12,
  '嘉義縣': 13,
  '台南市': 14, '臺南市': 14,
  '高雄市': 15,
  '屏東縣': 16,
  '宜蘭縣': 17,
  '花蓮縣': 18,
  '台東縣': 19, '臺東縣': 19,
  '澎湖縣': 20,
  '金門縣': 21,
  '連江縣': 22,
};

const SLICE_COLORS = [
  'var(--color-primary)',
  'var(--color-secondary)',
  'var(--color-info)',
  'var(--color-warning)',
  'var(--color-status-new)',
  'var(--color-chart-remaining)',
];

const TOP_SLICE_COUNT = 5;

interface DistributionSlice {
  name: string;
  value: number;
  share: string;
  color: string;
  cityLink: string | null;
}

interface TooltipPayloadItem {
  payload: DistributionSlice;
}

interface DonutTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<TooltipPayloadItem>;
}

function DonutTooltip({ active, payload }: DonutTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const slice = payload[0].payload;
  return (
    <div className={styles.tooltip}>
      <div className={styles.tooltipTitle}>{slice.name}</div>
      <div className={styles.tooltipRow}>
        <span>人數</span>
        <span className={styles.tooltipValue}>{slice.value.toLocaleString()} 人</span>
      </div>
      <div className={styles.tooltipRow}>
        <span>佔比</span>
        <span className={styles.tooltipValue}>{slice.share}%</span>
      </div>
    </div>
  );
}

interface CityProgressChartProps {
  data: CityProgressItem[];
}

export function CityProgressChart({ data }: CityProgressChartProps) {
  const [sortMode, setSortMode] = useState<SortMode>('total');
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const totals = useMemo(() => {
    const total = data.reduce((acc, item) => acc + item.total, 0);
    const surveyed = data.reduce((acc, item) => acc + item.surveyed, 0);
    const rate = total > 0 ? Math.round((surveyed / total) * 100) : 0;
    return { total, surveyed, rate };
  }, [data]);

  const distributionSlices = useMemo<DistributionSlice[]>(() => {
    const sorted = data.toSorted((a, b) => b.total - a.total);
    const top = sorted.slice(0, TOP_SLICE_COUNT);
    const rest = sorted.slice(TOP_SLICE_COUNT);

    const slices: DistributionSlice[] = top.map((item, idx) => ({
      name: item.city,
      value: item.total,
      share: totals.total > 0 ? ((item.total / totals.total) * 100).toFixed(1) : '0.0',
      color: SLICE_COLORS[idx] || SLICE_COLORS[SLICE_COLORS.length - 1],
      cityLink: item.city,
    }));

    if (rest.length > 0) {
      const restTotal = rest.reduce((acc, item) => acc + item.total, 0);
      slices.push({
        name: `其他 ${rest.length} 縣市`,
        value: restTotal,
        share: totals.total > 0 ? ((restTotal / totals.total) * 100).toFixed(1) : '0.0',
        color: SLICE_COLORS[5],
        cityLink: null,
      });
    }

    return slices;
  }, [data, totals.total]);

  const sortedCities = useMemo(() => {
    return data
      .map((item) => {
        const rate = item.total > 0 ? Math.round((item.surveyed / item.total) * 100) : 0;
        const share = totals.total > 0 ? ((item.total / totals.total) * 100).toFixed(1) : '0.0';
        const geoOrder = NORTH_TO_SOUTH_ORDER[item.city] ?? 99;
        return { ...item, rate, share, geoOrder };
      })
      .toSorted((a, b) => {
        if (sortMode === 'rate') {
          if (b.rate !== a.rate) return b.rate - a.rate;
          return b.total - a.total;
        }
        if (sortMode === 'geo') {
          if (a.geoOrder !== b.geoOrder) return a.geoOrder - b.geoOrder;
          return b.total - a.total;
        }
        return b.total - a.total;
      });
  }, [data, sortMode, totals.total]);

  if (data.length === 0) return null;

  return (
    <div className={styles.card}>
      <p className="srOnly">
        各縣市分布與普查進度總覽，共 {data.length} 個縣市，總計 {totals.total.toLocaleString()} 人，已普查 {totals.surveyed.toLocaleString()} 人（{totals.rate}%）。點擊任一縣市可前往該縣市名單。
      </p>

      {/* Left: Compact Distribution Donut (Top 5 + Other) */}
      <div className={styles.donutPanel}>
        <div className={styles.panelHeader}>
          <span className={styles.panelTitle}>人數分布</span>
          <span className={styles.panelMeta}>前 {Math.min(TOP_SLICE_COUNT, data.length)} 大縣市</span>
        </div>

        <div className={styles.donutBody}>
          <div
            className={styles.donutWrap}
            role="img"
            aria-label={`前 ${Math.min(TOP_SLICE_COUNT, data.length)} 大縣市人數占比圓環圖，總計 ${totals.total.toLocaleString()} 人`}
          >
            <ResponsiveContainer width="100%" height={184}>
              <PieChart>
                <Pie
                  data={distributionSlices}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={54}
                  outerRadius={80}
                  paddingAngle={2}
                  stroke="var(--color-surface)"
                  strokeWidth={2}
                  isAnimationActive={!prefersReducedMotion}
                >
                  {distributionSlices.map((slice) => (
                    <Cell key={slice.name} fill={slice.color} />
                  ))}
                </Pie>
                <Tooltip content={<DonutTooltip />} />
              </PieChart>
            </ResponsiveContainer>
            <div className={styles.donutCenter} aria-hidden="true">
              <span className={styles.donutCenterValue}>{totals.total.toLocaleString()}</span>
              <span className={styles.donutCenterLabel}>總人數</span>
            </div>
          </div>

          <ul className={styles.legendList}>
            {distributionSlices.map((slice) => {
              const content = (
                <>
                  <span
                    className={styles.legendSwatch}
                    style={{ backgroundColor: slice.color }}
                    aria-hidden="true"
                  />
                  <span className={styles.legendName}>{slice.name}</span>
                  <span className={styles.legendStat}>
                    <strong>{slice.value.toLocaleString()}</strong>
                    <span className={styles.legendShare}>{slice.share}%</span>
                  </span>
                </>
              );

              return (
                <li key={slice.name}>
                  {slice.cityLink ? (
                    <Link
                      href={`/members?city=${encodeURIComponent(slice.cityLink)}`}
                      className={styles.legendRowLink}
                    >
                      {content}
                    </Link>
                  ) : (
                    <div className={styles.legendRow}>{content}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      {/* Right: Compact Normalized Progress Grid for All Cities */}
      <div className={styles.listPanel}>
        <div className={styles.toolbar}>
          <span className={styles.panelTitle}>
            各縣市進度 <span className={styles.panelMeta}>（{data.length}）</span>
          </span>

          <div className={styles.sortGroup} role="group" aria-label="縣市排序方式">
            <button
              type="button"
              className={sortMode === 'total' ? styles.sortBtnActive : styles.sortBtn}
              aria-pressed={sortMode === 'total'}
              onClick={() => setSortMode('total')}
            >
              依總數
            </button>
            <button
              type="button"
              className={sortMode === 'rate' ? styles.sortBtnActive : styles.sortBtn}
              aria-pressed={sortMode === 'rate'}
              onClick={() => setSortMode('rate')}
            >
              依完成率
            </button>
            <button
              type="button"
              className={sortMode === 'geo' ? styles.sortBtnActive : styles.sortBtn}
              aria-pressed={sortMode === 'geo'}
              onClick={() => setSortMode('geo')}
            >
              北到南
            </button>
          </div>
        </div>

        <ul className={styles.cityGrid}>
          {sortedCities.map((city) => (
            <li key={city.city}>
              <Link
                href={`/members?city=${encodeURIComponent(city.city)}`}
                className={styles.cityRow}
                aria-label={`${city.city}，總共 ${city.total} 人，已普查 ${city.surveyed} 人，完成率 ${city.rate}%`}
              >
                <div className={styles.cityTop}>
                  <span className={styles.cityName}>{city.city}</span>
                  <span className={styles.cityMeta}>
                    <span className={styles.cityCount}>
                      {city.surveyed}/{city.total}
                    </span>
                    <span className={city.rate > 0 ? styles.cityRateDone : styles.cityRate}>
                      {city.rate}%
                    </span>
                  </span>
                </div>
                <div
                  className={styles.progressTrack}
                  role="progressbar"
                  aria-label={`${city.city} 普查進度`}
                  aria-valuenow={city.rate}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className={styles.progressFill}
                    style={{ width: `${city.rate}%` }}
                  />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
