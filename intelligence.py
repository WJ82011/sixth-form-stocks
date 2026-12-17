"""Local evidence calculations. No network, credentials or generated observations."""
import math

INTRADAY_SOURCES = {'finnhub_quote', 'finnhub_websocket_trade', 'finnhub_websocket_update', 'finnhub_websocket'}

def clean(raw, now, sources=None):
    out = {}
    for x in raw:
        t, p = x.get('t'), x.get('p')
        if (isinstance(t, (int, float)) and not isinstance(t, bool) and math.isfinite(t)
            and 946684800000 <= t <= now and isinstance(p, (int, float))
            and not isinstance(p, bool) and math.isfinite(p) and 0 < p <= 1e9
            and (sources is None or x.get('source') in sources)):
            out[t] = dict(x)
    return sorted(out.values(), key=lambda x: x['t'])


def overview(raw, now, hours):
    start = now - hours * 3600000
    pts = [x for x in clean(raw, now, INTRADAY_SOURCES) if x['t'] >= start]
    # Coverage is occupied one-minute slots, NOT a claim of continuous capture.
    slots = len({int((x['t'] - start) // 60000) for x in pts if x['t'] < now})
    gaps = [{'from': a['t'], 'to': b['t']} for a, b in zip(pts, pts[1:]) if b['t']-a['t'] > 300000]
    result = dict(hours=hours, start=start, end=now, count=len(pts), occupiedMinutes=slots,
                  requestedMinutes=hours*60, gaps=gaps, first=pts[0] if pts else None,
                  last=pts[-1] if pts else None, sources=sorted({x['source'] for x in pts}),
                  stale=not pts or now-pts[-1]['t'] > 300000,
                  complete=False, points=pts)
    if len(pts) >= 2:
        low=min(pts,key=lambda x:x['p']); high=max(pts,key=lambda x:x['p'])
        result.update(changePct=(pts[-1]['p']/pts[0]['p']-1)*100, low=low, high=high)
    return result


def fit(rows):
    # Fixed ridge penalty; learned intercept and slope on lagged log returns.
    n=len(rows); mx=sum(x for x,y in rows)/n; my=sum(y for x,y in rows)/n
    slope=sum((x-mx)*(y-my) for x,y in rows)/(sum((x-mx)**2 for x,y in rows)+0.01)
    return my-slope*mx, slope


def daily_model(raw, now):
    pts=clean(raw, now)
    # Daily close series only. Never mix local ticks with EOD training data.
    pts=[x for x in pts if x.get('source') == 'massive_daily']
    pts=pts[-500:]
    base=dict(status='insufficient', count=len(pts), required=90, source='Stored Massive split-adjusted daily closes',
              method='Uses the last daily price change to estimate the next one (ridge AR(1), penalty 0.01). Each past test learns only from earlier data',
              computedAt=now, notice='Recalculates when you check saved data while the app runs. It does not learn while the Mac is off. News and company figures are not used to predict prices.')
    if len(pts)<90: return base
    if any(not 20*3600000 <= b['t']-a['t'] <= 5*86400000 for a,b in zip(pts,pts[1:])):
        return dict(base,status='invalid_spacing')
    returns=[math.log(b['p']/a['p']) for a,b in zip(pts,pts[1:])]
    rows=list(zip(returns[:-1],returns[1:]))
    errors=[]; baseline=[]; signed=[]; predictions=[]; actuals=[]
    for i in range(60,len(rows)):
        a,b=fit(rows[:i]); pred=a+b*rows[i][0]; target=rows[i][1]
        # Avoid numeric overflow on corrupt/extreme histories; no optimistic output.
        if abs(pred)>1 or abs(target)>1: return dict(base,status='extreme_returns')
        predictions.append(pred); actuals.append(target)
        errors.append(abs(math.exp(pred-target)-1)*100)
        baseline.append(abs(math.exp(-target)-1)*100)
        signed.append(target-pred)
    a,b=fit(rows); pred=a+b*returns[-1]
    if abs(pred)>1: return dict(base,status='extreme_returns')
    # Earlier OOS residuals form an empirical error band; final third evaluates it.
    cut=max(10,len(signed)*2//3)
    calibration=sorted(abs(x) for x in signed[:cut])
    radius=calibration[min(len(calibration)-1,math.ceil(.9*len(calibration))-1)]
    evaluation=signed[cut:]
    return dict(base,status='ok',trainFrom=pts[0]['t'],trainTo=pts[-1]['t'],
                stale=now-pts[-1]['t']>5*86400000, coefficients={'intercept':a,'lagReturn':b},
                samples=len(errors), maePct=sum(errors)/len(errors), baselineMaePct=sum(baseline)/len(baseline),
                directionAccuracy=sum((p>0)==(y>0) for p,y in zip(predictions,actuals))/len(errors),
                bandCalibration=len(calibration),bandTests=len(evaluation),
                bandCoverage=sum(abs(x)<=radius for x in evaluation)/len(evaluation) if evaluation else None,
                nextChangePct=math.expm1(pred)*100, lastClose=pts[-1]['p'],
                lower=pts[-1]['p']*math.exp(pred-radius),upper=pts[-1]['p']*math.exp(pred+radius),
                predictedClose=pts[-1]['p']*math.exp(pred), empiricalRadius=radius)


def _day_iso(ms):
    if not isinstance(ms, (int, float)) or isinstance(ms, bool) or not math.isfinite(ms) or ms <= 0:
        return None
    try:
        import datetime as _dt
        return _dt.datetime.fromtimestamp(ms / 1000, _dt.timezone.utc).date().isoformat()
    except (OverflowError, OSError, ValueError):
        return None


def build_brief(packet, *, now=None, quote=None, profile=None, metrics=None,
                profile_at=None, metric_at=None, next_event=None, news_items=None,
                host='mac'):
    """Unified company brief for Market Desk Intelligence (Mac path).

    Authentic fields only — never invents ticks, closes, or fundamentals.
    """
    now = int(now if now is not None else 0) or 0
    sym = str((packet or {}).get('symbol') or 'AAPL').upper()
    evidence = []

    q_price = q_prev = q_chg = q_asof = None
    q_honesty = 'UNAVAILABLE'
    q_source = 'No authentic quote in local storage'
    q_provider = None
    if isinstance(quote, dict):
        c = quote.get('c')
        pc = quote.get('pc')
        if isinstance(c, (int, float)) and not isinstance(c, bool) and math.isfinite(c) and c > 0:
            q_price = float(c)
            if isinstance(pc, (int, float)) and not isinstance(pc, bool) and math.isfinite(pc) and pc > 0:
                q_prev = float(pc)
                q_chg = (q_price / q_prev - 1) * 100
            t = quote.get('t')
            if isinstance(t, (int, float)) and not isinstance(t, bool) and math.isfinite(t) and t > 0:
                q_asof = int(t if t > 1e11 else t * 1000)
            else:
                q_asof = quote.get('asOf') or quote.get('receivedAt') or now
            q_honesty = quote.get('honesty') or ('LIVE · CACHED' if quote.get('live') else 'SAVED')
            q_source = quote.get('source') or 'Locally recorded Finnhub quote · not a WebSocket tick tape'
            q_provider = quote.get('provider') or 'finnhub'

    day = (packet or {}).get('day') or {}
    last = day.get('last') if isinstance(day, dict) else None
    eod_close = eod_asof = None
    eod_honesty = 'UNAVAILABLE'
    eod_source = 'No authentic EOD close in local storage'
    eod_provider = None
    if isinstance(last, dict):
        p = last.get('p')
        t = last.get('t')
        if isinstance(p, (int, float)) and not isinstance(p, bool) and math.isfinite(p) and p > 0:
            eod_close = float(p)
            if isinstance(t, (int, float)) and not isinstance(t, bool) and math.isfinite(t):
                eod_asof = int(t)
            eod_honesty = 'SAVED'
            eod_source = 'Local Massive daily close (split-adjusted when stored as such)'
            eod_provider = 'massive'

    # Prefer last massive daily from model when day window is intraday ticks only.
    model = (packet or {}).get('model') or {}
    if eod_close is None and isinstance(model.get('lastClose'), (int, float)) and math.isfinite(model['lastClose']):
        eod_close = float(model['lastClose'])
        eod_asof = model.get('trainTo')
        eod_honesty = 'SAVED'
        eod_source = model.get('source') or 'Stored Massive split-adjusted daily closes'
        eod_provider = 'massive'

    prof_status = 'unavailable'
    prof = dict(name=None, industry=None, exchange=None, country=None, currency=None,
                marketCapMillions=None, peTTM=None, week52High=None, week52Low=None,
                asOf=profile_at or metric_at, honesty='UNAVAILABLE', source='Unavailable',
                notice='Company profile/metric not cached locally. Missing values are not filled in.',
                status='unavailable')
    if isinstance(profile, dict) and profile:
        metric_body = (metrics or {}).get('metric') if isinstance(metrics, dict) else {}
        if not isinstance(metric_body, dict):
            metric_body = {}
        pe = metric_body.get('peTTM')
        hi = metric_body.get('52WeekHigh')
        lo = metric_body.get('52WeekLow')
        cap = profile.get('marketCapitalization')
        prof = dict(
            status='ok',
            name=profile.get('name'),
            industry=profile.get('finnhubIndustry'),
            exchange=profile.get('exchange'),
            country=profile.get('country'),
            currency=profile.get('currency'),
            marketCapMillions=float(cap) if isinstance(cap, (int, float)) and not isinstance(cap, bool) and math.isfinite(cap) else None,
            peTTM=float(pe) if isinstance(pe, (int, float)) and not isinstance(pe, bool) and math.isfinite(pe) else None,
            week52High=float(hi) if isinstance(hi, (int, float)) and not isinstance(hi, bool) and math.isfinite(hi) else None,
            week52Low=float(lo) if isinstance(lo, (int, float)) and not isinstance(lo, bool) and math.isfinite(lo) else None,
            asOf=profile_at or metric_at,
            honesty='SAVED',
            source='Finnhub profile/metric · cached on this Mac (retrieval time ≠ reporting period)',
            notice='Cached provider figures. Missing metrics stay Unavailable — not invented.',
        )
        prof_status = 'ok'

    event = None
    if isinstance(next_event, dict) and next_event.get('date'):
        event = {
            'title': next_event.get('title'),
            'date': next_event.get('date'),
            'status': next_event.get('status') or next_event.get('kind'),
            'source': next_event.get('origin') or next_event.get('kindLabel') or 'Saved calendar',
            'note': next_event.get('window') or None,
            'honesty': 'SAVED',
            'window': next_event.get('window'),
            'daysUntil': next_event.get('daysUntil'),
        }

    financial = (packet or {}).get('financial') or {}
    sec_sources = list(financial.get('sources') or []) if isinstance(financial, dict) else []
    sec_honesty = 'UNAVAILABLE'
    if any('sec.gov' in str(s.get('url') or '') for s in sec_sources if isinstance(s, dict)):
        sec_honesty = 'SEC'
    elif sec_sources:
        sec_honesty = 'SAVED'

    def push(tab, ident, title, detail, as_of=None, as_of_label=None, honesty='SAVED', url=None):
        evidence.append({
            'id': ident, 'tab': tab, 'title': title, 'detail': detail,
            'asOf': as_of, 'asOfLabel': as_of_label or _day_iso(as_of),
            'honesty': honesty, 'url': url,
        })

    push('sources', 'src-quote', 'Last quote', q_source, q_asof, honesty=q_honesty)
    push('sources', 'src-eod', 'Last EOD close', eod_source, eod_asof,
         as_of_label=_day_iso(eod_asof), honesty=eod_honesty)
    push('sources', 'src-profile', 'Company profile / metric', prof['source'],
         prof.get('asOf'), honesty=prof['honesty'],
         url='https://finnhub.io/docs/api/company-profile2' if prof_status == 'ok' else None)
    if event:
        push('sources', 'src-event', 'Next calendar event',
             f"{event.get('title') or 'Event'} · {event.get('source') or ''}".strip(),
             as_of_label=event.get('date'), honesty=event['honesty'])

    for i, item in enumerate((news_items or [])[:8]):
        if not isinstance(item, dict):
            continue
        headline = item.get('headline') or item.get('title')
        if not headline:
            continue
        published = item.get('datetime')
        as_of = None
        if isinstance(published, (int, float)) and math.isfinite(published) and published > 0:
            as_of = int(published if published > 1e11 else published * 1000)
        url = item.get('url') if isinstance(item.get('url'), str) and item['url'].startswith('http') else None
        push('news', f'news-{i+1}', headline, item.get('source') or 'Publisher unreported',
             as_of, honesty='SAVED', url=url)

    for i, row in enumerate(sec_sources[:8]):
        if not isinstance(row, dict) or not row.get('title'):
            continue
        url = row.get('url') if isinstance(row.get('url'), str) and 'sec.gov' in row['url'] else None
        push('sec', f'sec-{i+1}', row['title'],
             f"Filed {row['published']}" if row.get('published') else 'Filing date unreported',
             as_of_label=row.get('published'),
             honesty='SEC' if url else 'SAVED', url=url)

    for key, label in (('hour', 'Past ~1 hour window'), ('day', 'Past ~24 hour / day window')):
        win = (packet or {}).get(key) or {}
        if not isinstance(win, dict):
            continue
        last_pt = win.get('last') if isinstance(win.get('last'), dict) else None
        as_of = last_pt.get('t') if last_pt else None
        push('chart', f'chart-{key}', label,
             f"{win.get('count') or 0} recorded prices · "
             f"{win.get('occupiedMinutes') or 0}/{win.get('requestedMinutes') or '?'} minutes occupied",
             as_of, honesty='SAVED')

    overall = 'SAVED'
    if q_honesty == 'LIVE · CACHED' or eod_honesty == 'LIVE · CACHED':
        overall = 'LIVE · CACHED'

    return {
        'symbol': sym,
        'name': prof.get('name'),
        'honesty': overall,
        'asOf': (packet or {}).get('asOf') or now,
        'asOfDay': _day_iso(eod_asof) or _day_iso(q_asof),
        'quote': {
            'price': q_price, 'previousClose': q_prev, 'changePct': q_chg,
            'asOf': q_asof, 'honesty': q_honesty, 'source': q_source, 'provider': q_provider,
        },
        'eod': {
            'close': eod_close, 'asOf': eod_asof, 'asOfDay': _day_iso(eod_asof),
            'honesty': eod_honesty, 'source': eod_source, 'provider': eod_provider,
        },
        'profile': prof,
        'nextEvent': event,
        'sec': {
            'summary': financial.get('summary') if isinstance(financial, dict) else None,
            'sources': sec_sources,
            'honesty': sec_honesty,
        },
        'evidence': evidence,
        'freshness': {
            'checkedAt': now,
            'quoteAgeMs': (now - q_asof) if q_asof is not None and now >= q_asof else None,
            'eodAgeMs': (now - eod_asof) if eod_asof is not None and now >= eod_asof else None,
            'notice': 'Timestamps are local retrieval or observation times. REST quotes are not a tick tape. Missing fields stay blank.',
        },
        'host': host,
    }
