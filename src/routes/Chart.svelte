<script lang="ts">
  import dayjs from 'dayjs';
  import {
    createChart,
    ColorType,
    type ISeriesApi,
    type Time,
    type MouseEventHandler,
    AreaSeries,
    type IRange,
    type IChartApi,
  } from 'lightweight-charts';
  import * as Ri from 'radashi';

  import SortableTh from '$components/SortableTh.svelte';
  import {min, max, average, median, stdDev} from '$lib/aggregates';
  import {canHover} from '$lib/dom';
  import {waitForPaint} from '$lib/events';
  import {formatMetric} from '$lib/format';
  import {compareForSort, toggleSortDirection, type TSortDirection} from '$lib/sort';
  import {isNotNull, isNull} from '$lib/type';
  import type {TFund} from '$types/funds';
  import {EMetric} from '$types/metrics';
  import type {TDerivedValue} from '$types/rolling';

  import Legend from './Legend.svelte';
  // import {isMobileHook} from './mobile.svelte';

  const colors = [
    '#3cb49b',
    '#e6194B',
    '#ffe119',
    '#4363d8',
    '#f58231',
    '#911eb4',
    '#42d4f4',
    '#f032e6',
    '#bfef45',
    '#fabed4',
    '#469990',
    '#dcbeff',
    '#9A6324',
    '#fffac8',
    '#800000',
    '#aaffc3',
    '#808000',
    '#ffd8b1',
    '#000075',
    '#a9a9a9',
  ];

  interface tProps {
    title: string;
    metric: EMetric;
    showAggregates: boolean;
    showLatestStats: boolean;
    data: Array<TFund & {data: TDerivedValue[]}>;
    hiddenFundValues: Set<string>;
    syncDateRange: boolean;
    syncedDateRange: {from: string; to: string} | null;
    setSyncedDateRange: (range: {from: string; to: string}) => void;
  }

  let props: tProps = $props();
  let legendData = $state<Array<{id: string; name: string; color: string; value: number | null}>>([]);
  let chartObj: IChartApi | null = null;
  let seriesList: Array<ISeriesApi<'Area'>> = [];
  let seriesStyles: Array<{id: string; color: string}> = [];
  let timeRange = $state<{from: string; to: string} | null>(null);
  let hoveredFundId = $state<string | null>(null);
  let isApplyingSyncedDateRange = false;
  let visibleData = $derived(props.data.filter(fund => !props.hiddenFundValues.has(fund.value)));

  const updateTimeRange = (range: {from: string; to: string} | null) => {
    timeRange = range;

    if (props.syncDateRange && isNotNull(range)) props.setSyncedDateRange(range);
  };

  const formatMonthYear = (date: string) => dayjs(date).format('MMM YYYY');

  const toMonthInputValue = (date: string) => dayjs(date).format('YYYY-MM');

  const getEndOfMonthDate = (monthValue: string) => dayjs(`${monthValue}-01`).endOf('month').format('YYYY-MM-DD');

  const updateTimeRangeBoundary = (boundary: 'from' | 'to', value: string) => {
    if (isNull(timeRange) || value === '') return;

    const date = getEndOfMonthDate(value);

    updateTimeRange(boundary === 'from' ? {...timeRange, from: date} : {...timeRange, to: date});
  };

  const setChartTimeRange = Ri.debounce({delay: 200}, (range: IRange<Time> | null) => {
    if (isNull(range)) {
      updateTimeRange(null);

      return;
    }

    const nextRange = {
      from: range.from.toString(),
      to: range.to.toString(),
    };

    if (isApplyingSyncedDateRange) {
      isApplyingSyncedDateRange = false;

      return;
    }

    updateTimeRange(nextRange);
  });

  let formatValue = $derived(formatMetric(props.metric));

  const setHoveredFund = (fundId: string | null) => {
    if (!canHover()) return;

    hoveredFundId = fundId;
  };

  // const isMobile = isMobileHook();

  const addChart = (element: HTMLDivElement, data: tProps['data']) => {
    const chart = createChart(element, {
      width: element.clientWidth,
      height: 300,
      autoSize: true,
      layout: {
        background: {type: ColorType.Solid, color: 'transparent'},
        textColor: 'white',
        attributionLogo: false,
        // fontSize: isMobile ? 8 : 16,
        fontSize: 14,
      },
      grid: {
        vertLines: {
          color: 'rgb(50, 50, 50)',
        },
        horzLines: {
          color: 'rgb(100, 100, 100)',
        },
      },
      crosshair: {
        horzLine: {
          visible: false,
          labelVisible: false,
        },
        vertLine: {
          labelBackgroundColor: '#1c947b',
        },
      },
      handleScale: {
        axisDoubleClickReset: true,
      },
      timeScale: {
        minBarSpacing: 0.2,
        barSpacing: 0.4,
      },
      localization: {
        priceFormatter: formatValue,
        dateFormat: 'MMM yyyy',
      },
    });

    chartObj = chart;

    const chartTimeScale = chart.timeScale();

    chartTimeScale.fitContent();
    setChartTimeRange(chartTimeScale.getVisibleRange());

    chartTimeScale.subscribeVisibleTimeRangeChange(setChartTimeRange);

    const handleCrosshairMove: MouseEventHandler<Time> = param => {
      interface tSeriesItem {
        value: number;
        customValues: {
          color: string;
        };
      }

      const map = new Map(
        Array.from(param.seriesData.values() as unknown as tSeriesItem[]).map(item => [item.customValues.color, item]),
      );

      for (const fund of legendData) {
        fund.value = map.get(fund.color)?.value ?? null;
      }
    };

    chart.subscribeCrosshairMove(handleCrosshairMove);

    const handleResize = () => chart.applyOptions({width: element.clientWidth});

    window.addEventListener('resize', handleResize);

    const addData = (data: tProps['data']) => {
      seriesList.forEach(series => chart.removeSeries(series));
      seriesList = [];
      seriesStyles = [];

      data.forEach((fund, i) => {
        const color = colors[i];

        const newSeries = chart.addSeries(AreaSeries, {
          // title: fund.title,
          lineWidth: 2,
          lineColor: color,
          topColor: 'transparent',
          bottomColor: 'transparent',
          priceLineVisible: false,
          crosshairMarkerRadius: 3,
          crosshairMarkerBorderWidth: 1,
          crosshairMarkerBorderColor: 'white',
          lastValueVisible: false,
          // topColor: color,
          // bottomColor: color + '00',
        });

        newSeries.setData(fund.data.map(item => ({time: item.date, value: item.value ?? 0, customValues: {color}})));

        seriesList.push(newSeries);
        seriesStyles.push({id: fund.value, color});
      });

      legendData = data.map((fund, i) => ({
        ...seriesStyles[i],
        name: fund.title,
        value: null,
      }));

      updateSeriesOpacity();
    };

    addData(data);

    return {
      update: async (data: tProps['data']) => {
        chart.unsubscribeCrosshairMove(handleCrosshairMove);

        addData(data);

        await waitForPaint();

        chart.subscribeCrosshairMove(handleCrosshairMove);
      },
      destroy: () => {
        window.removeEventListener('resize', handleResize);

        chart.remove();
      },
    };
  };

  const updateSeriesOpacity = () => {
    seriesList.forEach((series, index) => {
      const style = seriesStyles[index];
      const opacity = hoveredFundId === null || style?.id === hoveredFundId ? '' : '33';

      series.applyOptions({lineColor: `${style?.color}${opacity}`});
    });
  };

  $effect(() => {
    hoveredFundId;
    updateSeriesOpacity();
  });

  $effect(() => {
    if (!props.syncDateRange || isNull(timeRange) || isNotNull(props.syncedDateRange)) return;

    props.setSyncedDateRange(timeRange);
  });

  $effect(() => {
    const range = props.syncedDateRange;

    if (!props.syncDateRange || isNull(range) || (range.from === timeRange?.from && range.to === timeRange?.to)) return;

    isApplyingSyncedDateRange = true;
    timeRange = range;
  });

  $effect(() => {
    if (isNull(chartObj) || isNull(timeRange)) return;

    const timeScale = chartObj.timeScale();
    const chartRange = timeScale.getVisibleRange();

    if (timeRange.from === chartRange?.from.toString() && timeRange.to === chartRange?.to.toString()) return;

    timeScale.setVisibleRange(timeRange);
  });

  const getRawDataForStats = (data: TDerivedValue[], timeRange: {from: string; to: string}) =>
    data
      .filter(item => {
        if (isNull(item.value)) return false;

        const date = dayjs(item.date);

        return !date.isBefore(dayjs(timeRange.from)) && !date.isAfter(dayjs(timeRange.to));
      })
      .map(item => item.value as number);

  const getLatestDataForStats = (data: TDerivedValue[], timeRange: {from: string; to: string}) =>
    data.reduce<TDerivedValue | null>((latest, item) => {
      if (isNull(item.value)) return latest;

      const date = dayjs(item.date);

      return !date.isBefore(dayjs(timeRange.from)) && !date.isAfter(dayjs(timeRange.to)) ? item : latest;
    }, null);

  const formatAgg = (agg: number | null) => {
    if (isNull(agg)) return 'N / A';

    return formatValue(agg);
  };

  type tAggregateSortKey = 'index' | 'name' | 'latest' | 'min' | 'average' | 'median' | 'max' | 'stdDev';

  interface tAggregateRow {
    index: number;
    fund: TFund & {data: TDerivedValue[]};
    color: string;
    latest: TDerivedValue | null;
    min: number | null;
    average: number | null;
    median: number | null;
    max: number | null;
    stdDev: number | null;
  }

  let aggregateSortKey = $state<tAggregateSortKey | null>(null);
  let aggregateSortDirection = $state<TSortDirection>('asc');

  const toggleAggregateSort = (key: tAggregateSortKey) => {
    if (aggregateSortKey === key) {
      aggregateSortDirection = toggleSortDirection(aggregateSortDirection);
    } else {
      aggregateSortKey = key;
      aggregateSortDirection = 'asc';
    }
  };

  const aggregateColumns = $derived.by((): Array<{label: string; key: tAggregateSortKey}> => {
    const columns: Array<{label: string; key: tAggregateSortKey}> = [
      {label: '#', key: 'index'},
      {label: 'Name', key: 'name'},
    ];

    if (props.showLatestStats) columns.push({label: 'Latest', key: 'latest'});

    columns.push(
      {label: 'Min', key: 'min'},
      {label: 'Average', key: 'average'},
      {label: 'Median', key: 'median'},
      {label: 'Max', key: 'max'},
      {label: 'Std Dev', key: 'stdDev'},
    );

    return columns;
  });

  const aggregateRows = $derived.by((): tAggregateRow[] => {
    const range = timeRange;

    if (isNull(range)) return [];

    return visibleData.map((fund, index) => {
      const rawData = getRawDataForStats(fund.data, range);

      return {
        index,
        fund,
        color: colors[index],
        latest: getLatestDataForStats(fund.data, range),
        min: min(rawData),
        average: average(rawData),
        median: median(rawData),
        max: max(rawData),
        stdDev: stdDev(rawData),
      };
    });
  });

  const sortedAggregateRows = $derived.by(() => {
    const key = aggregateSortKey;

    if (isNull(key) || (key === 'latest' && !props.showLatestStats)) return aggregateRows;

    const direction = aggregateSortDirection;

    return [...aggregateRows].sort((a, b) => {
      if (key === 'index') return compareForSort(a.index, b.index, direction);
      if (key === 'name') return compareForSort(a.fund.title, b.fund.title, direction);
      if (key === 'latest') return compareForSort(a.latest?.value, b.latest?.value, direction);

      return compareForSort(a[key], b[key], direction);
    });
  });
</script>

<h2>{props.title}</h2>
<Legend metric={props.metric} data={legendData} {hoveredFundId} onHover={setHoveredFund} />
<div use:addChart={visibleData}></div>
{#if isNotNull(timeRange)}
  <div class="time-range">
    <input
      type="month"
      value={toMonthInputValue(timeRange.from)}
      onchange={event => updateTimeRangeBoundary('from', event.currentTarget.value)}
    />
    <input
      type="month"
      class="end-date"
      value={toMonthInputValue(timeRange.to)}
      onchange={event => updateTimeRangeBoundary('to', event.currentTarget.value)}
    />
    <button
      class="button"
      onclick={() => {
        chartObj?.timeScale().fitContent();
      }}>Reset</button
    >
  </div>
{/if}
{#if props.showAggregates && isNotNull(timeRange)}
  <div class="container">
    <h3>
      Aggregate Stats of {props.title} ({formatMonthYear(timeRange.from)} to {formatMonthYear(timeRange.to)})
    </h3>
    <div class="table-wrapper">
      <table>
        <thead>
          <tr>
            {#each aggregateColumns as column}
              <SortableTh
                label={column.label}
                isSorted={aggregateSortKey === column.key}
                direction={aggregateSortDirection}
                onSort={() => {
                  toggleAggregateSort(column.key);
                }}
              />
            {/each}
          </tr>
        </thead>
        <tbody>
          {#each sortedAggregateRows as row}
            <tr onmouseenter={() => setHoveredFund(row.fund.value)} onmouseleave={() => setHoveredFund(null)}>
              <td>{row.index + 1}</td>
              <td><span class="fund-color" style="--color: {row.color}"></span>{row.fund.title}</td>
              {#if props.showLatestStats}
                <td>
                  {isNotNull(row.latest)
                    ? `${formatAgg(row.latest.value)} (${formatMonthYear(row.latest.date)})`
                    : 'N / A'}
                </td>
              {/if}
              <td>{formatAgg(row.min)}</td>
              <td>{formatAgg(row.average)}</td>
              <td>{formatAgg(row.median)}</td>
              <td>{formatAgg(row.max)}</td>
              <td>{formatAgg(row.stdDev)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </div>
{/if}

<style lang="scss">
  .container {
    display: flex;
    flex-direction: column;
    gap: 10px;
    max-width: 100%;
  }

  .table-wrapper {
    max-width: 100%;
    overflow-x: auto;
  }

  table {
    width: 100%;
  }

  .time-range {
    display: flex;
    gap: 10px;
  }

  input[type='month'] {
    border: none;
    border-bottom: 3px solid #3cb49b;
    padding: 10px;
    background: none;

    @include mixins.for-mobile {
      padding: 5px;
      max-width: 120px;
      font-size: 12px;
    }

    &.end-date {
      margin-left: auto;
    }
  }

  h3 {
    text-align: center;
  }

  @media (hover: hover) {
    tbody tr:hover {
      background-color: #ffffff20;
    }
  }

  td {
    padding: 10px;
  }

  .fund-color {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    margin-right: 8px;
    display: inline-block;
    background-color: var(--color);
  }
</style>
