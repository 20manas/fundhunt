<script lang="ts">
  import type {TSortDirection} from '$lib/sort';

  interface tProps {
    label: string;
    isSorted: boolean;
    direction: TSortDirection;
    onSort: () => void;
  }

  let props: tProps = $props();

  const onKeydown = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;

    event.preventDefault();
    props.onSort();
  };
</script>

<th
  aria-sort={props.isSorted ? (props.direction === 'asc' ? 'ascending' : 'descending') : 'none'}
  tabindex={0}
  onclick={props.onSort}
  onkeydown={onKeydown}
>
  {props.label}
  {#if props.isSorted}
    <span class="sort-indicator">{props.direction === 'asc' ? '▲' : '▼'}</span>
  {/if}
</th>

<style lang="scss">
  th {
    text-align: left;
    padding: 10px;
    cursor: pointer;
    user-select: none;
  }

  .sort-indicator {
    margin-left: 5px;
    font-size: 10px;
  }
</style>
