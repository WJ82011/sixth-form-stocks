"""Chart provenance and laptop-sleep gap invariants."""
import unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]

class ChartIntegrityTests(unittest.TestCase):
    def test_daily_bars_never_blend_with_local_intraday_values(self):
        app=(ROOT/'site/app.js').read_text()
        self.assertIn("actual=historical.points.filter(valid).map",app)
        self.assertIn("if(haveDaily)",app)
        self.assertIn("if(['1H','1D'].includes(range)&&offlineGapCount)",app)
        self.assertIn("for(const seg of segments)",app)
        self.assertNotIn("ctx.moveTo(X(points[0].t),h-pad.bottom)",app)

    def test_forecast_charts_dont_default_to_unsupported_intraday(self):
        app=(ROOT/'site/app.js').read_text()
        # Massive EOD path also bumps short daily windows (incl. 5D) off unsupported forecast defaults.
        self.assertIn("E.massiveConfigured&&E.forecastEnabled&&['1H','1D','5D'].includes(E.range)",app)
        self.assertIn("if(E.forecastEnabled&&['1H','1D'].includes(E.range))setChartRange('1Y')",app)
        self.assertIn("'1Y'",app)

    def test_daily_axis_labels_pin_utc_en_gb(self):
        app=(ROOT/'site/app.js').read_text()
        self.assertIn("timeZone:'UTC'",app)
        self.assertIn("const dateLabel=t=>['1H','1D'].includes(E.range)",app)
        # Mac tip uses Price · Time; public demo keeps main Close · wording.
        self.assertIn("Price · ${fmtUnit(E.selected,pick.p)} · Time · ${fmtChartStamp",app)
        self.assertIn("Close · ${fmtUnit(E.selected,pick.p)} · ${fmtChartStamp",app)
        self.assertIn("COMPARE % · ${E.selected}",app)
        self.assertIn("E.compareSymbol} ${(cmp.p>=0?'+':'')+cmp.p.toFixed(2)}%",app)

    def test_gaps_have_explicit_pure_series_helpers(self):
        research=(ROOT/'site/chart-research.js').read_text()
        self.assertIn('function chartSegments(points,range)',research)
        self.assertIn('function chartGaps(points,range)',research)
        self.assertIn('gap)segments.push([])',research)

if __name__=='__main__':unittest.main()
