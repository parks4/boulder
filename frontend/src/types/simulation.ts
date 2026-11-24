/**
 * A single arbitrary named x/y series a plugin attaches to a reactor's
 * `extra_series`. Boulder has no built-in concept of what this represents —
 * it is rendered generically as its own chart in the Plots tab.
 */
export interface ExtraSeriesEntry {
  /** Chart/trace name. */
  name: string;
  x: number[];
  x_label: string;
  y: number[];
  y_label: string;
  /** Optional second quantity on the same x, drawn against a right-hand axis. */
  y2?: number[];
  y2_label?: string;
}

/** Time-series data for a single reactor. */
export interface ReactorSeries {
  T: number[];
  P: number[];
  X: Record<string, number[]>;
  /** Mass fractions per species (optional for backward compatibility). */
  Y?: Record<string, number[]>;
  /**
   * True when the series represents a spatial (axial) profile (e.g. a plug-flow reactor).
   * In this case `x` holds axial position [m] and `t` holds residence time [s].
   */
  is_spatial?: boolean;
  /** Axial position array [m] — only present when is_spatial is true. */
  x?: number[];
  /** Residence-time array [s] — only present when is_spatial is true. */
  t?: number[];
  /** Per-FBS-iteration heat-loss [kW] — only present when is_spatial is true. */
  fbs_convergence?: number[];
  /**
   * Arbitrary plugin-defined named x/y series not covered by the built-in
   * T/P/X/Y fields (e.g. a physical quantity a plugin computes along a
   * spatial or residence-time axis, per reactor). Each entry renders as its
   * own additional chart in the Plots tab's spatial/residence section —
   * there is no fixed or whitelisted set of expected names.
   */
  extra_series?: ExtraSeriesEntry[];
  /** True when the reactor is a Perfectly Stirred Reactor (PSR/CSTR). */
  is_psr?: boolean;
  /**
   * True when the series is a physical residence-time profile (closed CSTR /
   * Lagrangian parcel), not a solver convergence trace.  ``t`` holds residence
   * time [s] on the x-axis in the Plots tab.
   */
  is_residence?: boolean;
  /**
   * Composite / staged stage solvers may report which internal model was
   * active when: the ordered model names, plus the switch times [s] between
   * consecutive models (length = model_sequence.length - 1). Shown as the
   * model timeline in the Convergence tab.
   */
  model_sequence?: string[];
  switch_times_s?: number[];
  /**
   * Post-solve mass/energy conservation check for this node, if the backend
   * provides one. Absent for boundary nodes (pure source/sink) and for
   * reactor kinds the check couldn't run for.
   */
  conservation?: NodeConservation;
}

/** Per-node mass/energy balance: sum(in) vs sum(out) at the solved state. */
export interface NodeConservation {
  mass_in_kg_s: number;
  mass_out_kg_s: number;
  energy_in_kw: number;
  energy_out_kw: number;
  mass_closes: boolean;
  energy_closes: boolean;
  /**
   * `false` for a node whose temperature is imposed (energy equation off):
   * its energy balance is not a check, `energy_closes` is ignored and the
   * imbalance is reported as `implied_heat_kw`. Absent means checked.
   */
  energy_checked?: boolean;
  /** Heat [kW] the imposed temperature implies (out − in), with `energy_checked: false`. */
  implied_heat_kw?: number;
}

/** Connection (e.g. MFC) report from backend: mass and volumetric flow rates. */
export interface ConnectionReport {
  mass_flow_rate?: number;
  volumetric_flow_real_m3_s?: number;
  volumetric_flow_normal_m3_s?: number;
  source_id?: string;
  target_id?: string;
}

/** Intermediate progress snapshot streamed via SSE. */
export interface SimulationProgress {
  is_running: boolean;
  is_complete: boolean;
  /**
   * A stop was requested (DELETE /api/simulations/{id}) but the solve
   * thread hasn't exited yet — cooperative, so it can lag the request by up
   * to one stage. "Stopped" is derived, not a separate flag:
   * `is_stopping && !is_running`.
   */
  is_stopping?: boolean;
  error_message?: string | null;
  /** Staged-solver build counters — updated after each stage completes. */
  stages_done?: number;
  n_stages?: number;
  /**
   * Stage ids that have finished solving, in completion order. Stages solve
   * strictly sequentially, so the first stage id (in config.groups
   * declaration order) not yet in this list is the one currently running —
   * drives the live per-node "calculating" indicator on the graph.
   */
  completed_stage_ids?: string[];
  times: number[];
  reactors_series: Record<string, ReactorSeries>;
  reactor_reports?: Record<string, unknown>;
  connection_reports?: Record<string, ConnectionReport>;
  /** Total simulation time in seconds (for progress %). */
  total_time?: number | null;
}

/** Full results returned on simulation completion. */
export interface SimulationResults extends SimulationProgress {
  code_str?: string;
  summary?: unknown[];
  sankey_links?: Record<string, unknown> | null;
  sankey_nodes?: string[] | null;
  elapsed_time?: number | null;
  /**
   * Authoritative node list after the staged-solver build completes.
   * The client replaces configStore.nodes with this list wholesale so that
   * synthesised stream-point diamonds and removed original inter-stage edges
   * are always in sync with the Cantera topology.
   * Always sent together with updated_connections; never sent partially.
   */
  updated_nodes?: Array<{
    id: string;
    type: string;
    group?: string | null;
    properties: Record<string, unknown>;
    metadata?: Record<string, unknown> | null;
    /** Custom ReactorNet subclass dotted-path (Pydantic default: null). */
    network_class?: string | null;
  }> | null;
  /**
   * Authoritative connection list after the staged-solver build completes.
   * See updated_nodes — always sent together with it.
   */
  updated_connections?: Array<{
    id: string;
    source: string;
    target: string;
    type: string;
    properties: Record<string, unknown>;
    metadata?: Record<string, unknown> | null;
    /** Staged-solving group tag — required to route connections to the correct
     *  YAML stage block during merge_config_into_yaml. */
    group?: string | null;
    /** True for logical (kind-less) inter-stage connections. */
    logical?: boolean | null;
    /** Per-stage mechanism-switch spec (htol / Xtol thresholds). */
    mechanism_switch?: Record<string, unknown> | null;
  }> | null;
}
