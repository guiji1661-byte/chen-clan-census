'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  LabelList,
} from 'recharts';
import styles from './city-progress-chart.module.css';

export interface CityProgressItem {
  city: string;
  total: number;
  surveyed: number;
}

interface ChartRow {
  city: string;
  total: number;
  surveyed: number;
  pending: number;
  rate: number;
  summaryLabel: string;
}

type SortMode = 'total' | 'rate';

interface TooltipPayloadItem {
  payload: ChartRow;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<TooltipPayloadItem>;
}

function CustomTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0].payload;
  return (
    <div className={styles.tooltip}>
      <div className={styles.tooltipTitle}>{row.city}</div>
      <div className={styles.tooltipRow}>
        <span>總人數</span>
        <span className={styles.tooltipValue}>{row.total.toLocaleString()} 人</span>
      </div>
      <div className={styles.tooltipRow}>
        <span>已普查</span>
        <span className={styles.tooltipValue}>{row.surveyed.toLocaleString()} 人</span>
      </div>
      <div className={styles.tooltipRow}>
        <span>待普查</span>
        <span className={styles.tooltipValue}>{row.pending.toLocaleString()} 人</span>
      </div>
      <div className={styles.tooltipRow}>
        <span>完成率</span>
        <span className={styles.tooltipValue}>{row.rate}%</span>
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

  const chartData = useMemo<ChartRow[]>(() => {
    const rows = data.map((item) => {
      const pending = Math.max(0, item.total - item.surveyed);
      const rate = item.total > 0 ? Math.round((item.surveyed / item.total) * 100) : 0;
      return {
        city: item.city,
        total: item.total,
        surveyed: item.surveyed,
        pending,
        rate,
        summaryLabel: `${item.surveyed}/${item.total} (${rate}%)`,
      };
    });

    return rows.toSorted((a, b) => {
      if (sortMode === 'rate') {
        if (b.rate !== a.rate) return b.rate - a.rate;
      }
      return b.total - a.total;
    });
  }, [data, sortMode]);

  const totals = useMemo(() => {
    const total = data.reduce((acc, item) => acc + item.total, 0);
    const surveyed = data.reduce((acc, item) => acc + item.surveyed, 0);
    const rate = total > 0 ? Math.round((surveyed / total) * 100) : 0;
    return { total, surveyed, rate };
  }, [data]);

  if (data.length === 0) return null;

  const chartHeight = Math.max(260, chartData.length * 44 + 40);

  return (
    <div className={styles.card}>
      <p className="srOnly">
        各縣市普查進度橫向長條圖，共 {data.length} 個縣市，總計 {totals.total.toLocaleString()} 人，已普查 {totals.surveyed.toLocaleString()} 人（{totals.rate}%）。下方表格提供完整數值明細。
      </p>

      <div className={styles.toolbar}>
        <div className={styles.legend} aria-hidden="true">
          <span className={styles.legendItem}>
            <span className={styles.swatchSurveyed} />
            <span>已普查</span>
          </span>
          <span className={styles.legendItem}>
            <span className={styles.swatchPending} />
            <span>待普查</span>
          </span>
        </div>

        <div className={styles.sortGroup} role="group" aria-label="圖表排序方式">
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
        </div>
      </div>

      <div className={styles.chartScroll}>
        <div
          className={styles.chartInner}
          style={{ height: `${chartHeight}px` }}
          role="img"
          aria-label={`各縣市普查進度圖表，目前依${sortMode === 'total' ? '總人數' : '完成率'}由高至低排列`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              layout="vertical"
              margin={{ top: 8, right: 140, left: 8, bottom: 8 }}
              barCategoryGap="24%"
            >
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-light)" horizontal={false} />
              <XAxis
                type="number"
                tick={{ fill: 'var(--color-text-secondary)', fontSize: 13 }}
                stroke="var(--color-border)"
                allowDecimals={false}
              />
              <YAxis
                type="category"
                dataKey="city"
                width={84}
                tick={{ fill: 'var(--color-text-primary)', fontSize: 14, fontWeight: 500 }}
                stroke="var(--color-border)"
              />
              <Tooltip
                cursor={{ fill: 'var(--color-surface-hover)' }}
                content={<CustomTooltip />}
              />
              <Bar
                dataKey="surveyed"
                name="已普查"
                stackId="progress"
                fill="var(--color-secondary)"
                isAnimationActive={!prefersReducedMotion}
              />
              <Bar
                dataKey="pending"
                name="待普查"
                stackId="progress"
                fill="var(--color-chart-remaining)"
                stroke="var(--color-border)"
                radius={[0, 4, 4, 0]}
                isAnimationActive={!prefersReducedMotion}
              >
                <LabelList
                  dataKey="summaryLabel"
                  position="right"
                  offset={8}
                  style={{
                    fill: 'var(--color-text-primary)',
                    fontSize: 13,
                    fontWeight: 600,
                  }}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
