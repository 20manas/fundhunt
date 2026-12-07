<script lang="ts">
  import SortableTh from '$components/SortableTh.svelte';
  import {formatMetric} from '$lib/format';
  import {compareForSort, toggleSortDirection, type TSortDirection} from '$lib/sort';
  import {isNotNullish, isNull} from '$lib/type';
  import type {TFund} from '$types/funds';
  import type {EMetric} from '$types/metrics';

  type tRow = TFund & {data?: number; startDate?: string; endDate?: string};

  interface tProps {
    title: string;
    metric: EMetric;
    data: tRow[];
    hiddenFundValues: Set<string>;
  }

  let props: tProps = $props();

  type tSortKey = 'index' | 'name' | 'startDate' | 'data';

  const columns: Array<{label: string; key: tSortKey}> = [
    {label: '#', key: 'index'},
    {label: 'Name', key: 'name'},
    {label: 'Date Range', key: 'startDate'},
    {label: 'Value', key: 'data'},
  ];

  const rows = $derived.by(() =>
    props.data.map((row, index) => ({...row, index})).filter(row => !props.hiddenFundValues.has(row.value)),
  );

  let sortKey = $state<tSortKey | null>(null);
  let sortDirection = $state<TSortDirection>('asc');

  const toggleSort = (key: tSortKey) => {
    if (sortKey === key) {
      sortDirection = toggleSortDirection(sortDirection);
    } else {
      sortKey = key;
      sortDirection = 'asc';
    }
  };

  const sortedRows = $derived.by(() => {
    const key = sortKey;

    if (isNull(key)) return rows;

    const direction = sortDirection;

    return [...rows].sort((a, b) => {
      if (key === 'index') return compareForSort(a.index, b.index, direction);
      if (key === 'name') return compareForSort(a.title, b.title, direction);
      if (key === 'startDate') return compareForSort(a.startDate, b.startDate, direction);

      return compareForSort(a.data, b.data, direction);
    });
  });
</script>

<h2>All-time {props.title}</h2>
<div class="table-wrapper">
  <table class="all-time-table">
    <thead>
      <tr>
        {#each columns as column}
          <SortableTh
            label={column.label}
            isSorted={sortKey === column.key}
            direction={sortDirection}
            onSort={() => {
              toggleSort(column.key);
            }}
          />
        {/each}
      </tr>
    </thead>
    <tbody>
      {#each sortedRows as row}
        <tr>
          <td>{row.index + 1}</td>
          <td>{row.title}</td>
          <td>{row.startDate} to {row.endDate}</td>
          <td>{isNotNullish(row.data) && formatMetric(props.metric)(row.data)} </td>
        </tr>
      {/each}
    </tbody>
  </table>
</div>

<style lang="scss">
  h2 {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .table-wrapper {
    max-width: 100%;
    overflow-x: auto;
  }

  table {
    @include mixins.for-desktop {
      min-width: 600px;
    }

    @include mixins.for-mobile {
      width: 100%;
    }
  }

  td {
    text-align: left;
    padding: 10px;
  }

  @media (hover: hover) {
    .all-time-table tbody tr:hover {
      background-color: #ffffff20;
    }
  }
</style>
