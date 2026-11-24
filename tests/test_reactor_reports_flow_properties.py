"""Reactor reports carry velocity and space time when the geometry is explicit."""

import math
from types import SimpleNamespace

import cantera as ct
import pytest

from boulder.simulation_worker import flow_properties_of, generate_reactor_reports


@pytest.fixture(scope="module")
def solved():
    """Return a solved feed -> reactor -> outlet network (gri30, 0.2 m3, 0.05 kg/s)."""
    gas = ct.Solution("gri30.yaml")
    gas.TPX = 300.0, ct.one_atm, "CH4:1, O2:2, N2:7.52"
    feed = ct.Reservoir(gas, clone=True)
    gas.equilibrate("HP")
    reactor = ct.IdealGasReactor(gas, volume=0.2, clone=True)
    outlet = ct.Reservoir(gas, clone=True)
    mfc = ct.MassFlowController(feed, reactor, mdot=0.05)
    pc = ct.PressureController(reactor, outlet, primary=mfc, K=1e-5)
    net = ct.ReactorNet([reactor])
    net.advance_to_steady_state()
    return SimpleNamespace(
        reactor=reactor,
        feed=feed,
        connections={"feed_to_reactor": mfc, "reactor_to_outlet": pc},
    )


def _converter(solved, props):
    return SimpleNamespace(
        reactors={"reactor": solved.reactor},
        connections=solved.connections,
        _last_config={"nodes": [{"id": "reactor", "properties": props}]},
    )


def test_default_geometry_gives_no_flow_property(solved):
    """Assert nothing is computed when neither volume nor section is in the YAML."""
    assert flow_properties_of(_converter(solved, {}), "reactor", solved.reactor) == {}


def test_explicit_volume_gives_the_space_time(solved):
    """Assert space time = V / Q0, Q0 at the inlet's own density."""
    flow = flow_properties_of(
        _converter(solved, {"volume": 0.2}), "reactor", solved.reactor
    )
    assert flow == {
        "space_time": pytest.approx(0.2 / (0.05 / solved.feed.phase.density))
    }


def test_explicit_diameter_gives_the_outlet_velocity(solved):
    """Assert velocity = mdot / (rho_out * pi D^2 / 4), and it shows in the report."""
    conv = _converter(solved, {"diameter": 0.3})
    expected = 0.05 / (solved.reactor.phase.density * math.pi * 0.3**2 / 4)
    flow = flow_properties_of(conv, "reactor", solved.reactor)
    assert flow == {"velocity": pytest.approx(expected)}

    results = {"reactors": {"reactor": {"T": [2200.0], "P": [ct.one_atm], "X": {}}}}
    report = generate_reactor_reports(conv, results)["reactor"]
    assert report["velocity"] == pytest.approx(expected)
    assert f"Outlet velocity: {expected:.3g} m/s" in report["reactor_report"]
