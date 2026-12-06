"""Portfolio insights from the existing practice ledger. No new prices are invented."""
import datetime as dt

import portfolio3


def _note(holding):
    mark = holding.get('mark')
    if not mark:
        return 'No saved price. This holding is left out of the current total.'
    if holding.get('staleMark'):
        return 'Price dated ' + mark['date'] + ' is ' + str(holding.get('markAgeDays')) + ' days old. It is not used in the current total.'
    return 'Valued with the saved price dated ' + mark['date'] + '.'


def _groups(rows, key):
    found = {}
    for row in rows:
        name = row[key]
        bucket = found.setdefault(name, {'label': name, 'sharePct': 0, 'costUSD': 0, 'valueUSD': 0})
        bucket['sharePct'] += row['sharePct'] or 0
        bucket['costUSD'] += row['costBasisUSD']
        if row['valueUSD'] is not None:
            bucket['valueUSD'] += row['valueUSD']
    groups = list(found.values())
    for group in groups:
        group['large'] = group['sharePct'] >= 25
    groups.sort(key=lambda group: (-group['sharePct'], group['label']))
    return groups


def _prior_calendar_day(day):
    return (portfolio3.date(day) - dt.timedelta(days=1)).isoformat()


def _net_external_flows(ledger, day):
    """Deposits minus withdrawals on one calendar day. Buys/sells stay inside P&L."""
    net = 0.0
    for row in ledger:
        if row.get('date') != day:
            continue
        kind = row.get('kind')
        amount = row.get('amount')
        if kind == 'DEPOSIT' and isinstance(amount, (int, float)) and not isinstance(amount, bool):
            net += float(amount)
        elif kind == 'WITHDRAW' and isinstance(amount, (int, float)) and not isinstance(amount, bool):
            net -= float(amount)
    return net


def pnl_story(account, ledger, marks, comparison=None):
    """Day vs total practice P&L from existing ledger + dated marks only.

    Percent returns appear only when marked history supports them; otherwise None (UI shows —).
    Never invents prices or fills. Practice ledger stays labelled HYPOTHETICAL.
    """
    comparison = comparison or {}
    base = {
        'status': 'empty',
        'label': 'HYPOTHETICAL',
        'asOf': account.get('asOf'),
        'depositsUSD': account.get('depositsUSD') or 0,
        'withdrawalsUSD': account.get('withdrawalsUSD') or 0,
        'netContributionsUSD': account.get('netContributionsUSD') or 0,
        'realisedUSD': account.get('realisedUSD') or 0,
        'unrealisedUSD': None,
        'totalPnLUSD': None,
        'totalReturnPct': None,
        'totalReturnMethod': None,
        'day': {
            'status': 'withheld',
            'date': account.get('asOf'),
            'priorDate': None,
            'pnlUSD': None,
            'returnPct': None,
            'notice': 'Add a practice record and dated marks before day P&L can be shown.',
        },
        'notice': 'Hypothetical practice ledger only · not a brokerage statement and not tax advice. Missing marks stay missing.',
    }
    try:
        clean = portfolio3.events(ledger)
    except portfolio3.LedgerError as error:
        base['status'] = 'withheld'
        base['notice'] = str(error)
        base['day']['notice'] = str(error)
        return base
    if not clean:
        return base

    complete = bool(account.get('complete'))
    realised = account.get('realisedUSD') or 0
    unrealised = account.get('knownUnrealisedUSD') if complete else None
    total_pnl = account.get('gainAfterCashFlowsUSD') if complete else None
    if total_pnl is None and complete and unrealised is not None:
        total_pnl = realised + unrealised

    total_return_pct = None
    total_return_method = None
    if comparison.get('status') == 'ok' and isinstance(comparison.get('modifiedDietzPct'), (int, float)) and not isinstance(comparison.get('modifiedDietzPct'), bool):
        total_return_pct = float(comparison['modifiedDietzPct'])
        total_return_method = 'modifiedDietz'

    as_of = account.get('asOf')
    prior = _prior_calendar_day(as_of) if as_of else None
    day = {
        'status': 'withheld',
        'date': as_of,
        'priorDate': prior,
        'pnlUSD': None,
        'returnPct': None,
        'notice': 'Day P&L needs a complete marked valuation on both ' + (prior or 'the prior day') + ' and ' + (as_of or 'today') + '. Missing marks stay missing — no invented fills.',
    }
    if prior and as_of:
        try:
            prior_account = portfolio3.calculate(clean, marks, prior)
        except portfolio3.LedgerError as error:
            day['notice'] = str(error) + ' Day P&L is withheld.'
            prior_account = None
        if prior_account and prior_account.get('complete') and complete:
            prior_total = prior_account.get('totalValueUSD')
            current_total = account.get('totalValueUSD')
            if (
                isinstance(prior_total, (int, float)) and not isinstance(prior_total, bool)
                and isinstance(current_total, (int, float)) and not isinstance(current_total, bool)
                and prior_total > 0
            ):
                flows = _net_external_flows(clean, as_of)
                pnl = current_total - prior_total - flows
                day = {
                    'status': 'ok',
                    'date': as_of,
                    'priorDate': prior,
                    'pnlUSD': pnl,
                    'returnPct': (pnl / prior_total) * 100,
                    'netExternalFlowsUSD': flows,
                    'priorValueUSD': prior_total,
                    'notice': (
                        'Day change uses complete marked portfolio value on '
                        + prior
                        + ' and '
                        + as_of
                        + ', after removing same-day deposits and withdrawals. '
                        'Buys, sells, fees and dividends stay inside the day figure. Missing marks are never filled in.'
                    ),
                }
            else:
                day['notice'] = 'Day P&L is withheld until both valuation days have a positive complete marked total.'
        elif prior_account and not prior_account.get('complete'):
            day['notice'] = (
                'Prior day '
                + prior
                + ' is incomplete (missing or stale marks). Day P&L and day % stay withheld.'
            )
        elif not complete:
            day['notice'] = 'Current valuation is incomplete. Day P&L and day % stay withheld until every open holding has a usable mark.'

    status = 'ok' if complete else 'partial'
    notice = (
        'Hypothetical practice P&L · deposits are cash you recorded, not investment return. '
        'Realised comes from closed lots; unrealised uses dated marks within seven days. '
        'Total % uses Modified Dietz only when marked history supports the start and end valuations; otherwise it stays —.'
    )
    if not complete:
        notice += ' Unrealised and total P&L stay withheld while any open holding lacks a usable mark.'
    if total_return_pct is None:
        notice += ' Total return % is unavailable until two supported marked valuations exist (or comparison status is ok).'

    return {
        'status': status,
        'label': 'HYPOTHETICAL',
        'asOf': as_of,
        'depositsUSD': account.get('depositsUSD') or 0,
        'withdrawalsUSD': account.get('withdrawalsUSD') or 0,
        'netContributionsUSD': account.get('netContributionsUSD') or 0,
        'realisedUSD': realised,
        'unrealisedUSD': unrealised,
        'totalPnLUSD': total_pnl,
        'totalReturnPct': total_return_pct,
        'totalReturnMethod': total_return_method,
        'day': day,
        'notice': notice,
    }


def concentration_shock(account, rows, shock_pct=-10):
    """Labelled hypothetical: apply a % move to the largest marked holding only.

    Uses existing dated marks / portfolio values only. Cash stays unchanged.
    Missing marks stay missing — no invented fills.
    """
    shock = float(shock_pct)
    base = {
        'status': 'withheld',
        'shockPct': shock,
        'label': 'HYPOTHETICAL',
        'cashUnchanged': True,
        'symbol': None,
        'holdingValueUSD': None,
        'weightPct': None,
        'impactUSD': None,
        'portfolioImpactPct': None,
        'stressedTotalUSD': None,
        'notice': 'Need a saved mark (within seven days) for at least one open holding before this concentration scenario can run. Missing prices stay missing.',
    }
    priced = [row for row in rows if row.get('valueUSD') is not None]
    if not priced:
        return base
    largest = max(priced, key=lambda row: (row['valueUSD'], row['symbol']))
    impact = largest['valueUSD'] * shock / 100
    total = account.get('totalValueUSD')
    complete = bool(account.get('complete') and total is not None and total > 0)
    portfolio_pct = impact / total * 100 if complete else None
    stressed = total + impact if complete else None
    status = 'ok' if complete else 'partial'
    notice = (
        'Hypothetical only · not a forecast and not a placed order. '
        'Applies ' + f'{shock:g}' + '% to the largest holding that already has a usable dated mark. '
        'Cash is unchanged. Other holdings and missing marks are left as recorded.'
    )
    if status == 'partial':
        notice += ' Portfolio percentage impact is withheld until every open holding has a usable mark.'
    return {
        'status': status,
        'shockPct': shock,
        'label': 'HYPOTHETICAL',
        'cashUnchanged': True,
        'symbol': largest['symbol'],
        'holdingValueUSD': largest['valueUSD'],
        'weightPct': largest.get('sharePct'),
        'impactUSD': impact,
        'portfolioImpactPct': portfolio_pct,
        'stressedTotalUSD': stressed,
        'priceDate': largest.get('priceDate'),
        'priceNote': largest.get('priceNote') or '',
        'notice': notice,
    }


def comparison(ledger, marks, spy, as_of=None):
    """Modified Dietz from the first practice date to the valuation date, beside SPY closes on those exact dates."""
    try:
        clean = portfolio3.events(ledger)
    except portfolio3.LedgerError as error:
        return {'status': 'withheld', 'notice': str(error)}
    if not clean:
        return {'status': 'empty', 'notice': 'Add a practice record before comparing with SPY.'}
    start = min(row['date'] for row in clean)
    end = as_of or dt.datetime.now(dt.timezone.utc).date().isoformat()
    try:
        portfolio3.date(end)
        opening = portfolio3.checkpoint(clean, marks, start)
        closing = portfolio3.checkpoint(clean, marks, end)
    except portfolio3.LedgerError as error:
        return {'status': 'withheld', 'start': start, 'end': end, 'notice': str(error) + ' The SPY comparison waits until every holding has a saved price on the first practice date and on the valuation date.'}
    result = portfolio3.performance(clean, [opening, closing], spy or [])
    result['start'] = start
    result['end'] = end
    result['flows'] = [{'date': row['date'], 'kind': row['kind'], 'amount': row['amount']} for row in result.get('externalFlows') or []]
    result['explanation'] = 'The portfolio figure is Modified Dietz. The starting value is the practice account on the first record date, after that day’s records. Later deposits and withdrawals are weighted by how many days they were in the account. Buys, sells, fees and dividends stay inside the result. SPY is the change between its saved closes on those two dates only. A missing SPY close is left missing. SPY dividends are not added, so this is not a total-return comparison.'
    if result.get('status') == 'ok' and result.get('benchmarkPriceChangePct') is None:
        result['spyNote'] = 'No saved SPY close on ' + start + ' and ' + end + ' together. The portfolio figure is still shown. The SPY percentage is withheld.'
    elif result.get('status') == 'ok':
        result['spyNote'] = 'SPY uses the saved close on ' + start + ' and the saved close on ' + end + '.'
    return result


def build(ledger, marks, sectors=None, spy=None, as_of=None):
    account = portfolio3.calculate(ledger, marks, as_of)
    sectors = sectors or {}
    cost = sum(row['costBasisUSD'] for row in account['holdings'])
    basis = 'value' if account['complete'] else 'cost'
    rows = []
    for holding in account['holdings']:
        if basis == 'value' and account['totalValueUSD']:
            share = holding['valueUSD'] / account['totalValueUSD'] * 100
        elif cost:
            share = holding['costBasisUSD'] / cost * 100
        else:
            share = None
        realised = holding.get('realisedUSD') or 0
        unrealised = holding.get('unrealisedUSD')
        rows.append({
            'symbol': holding['symbol'],
            'sector': sectors.get(holding['symbol']) or 'Sector not recorded',
            'costBasisUSD': holding['costBasisUSD'],
            'valueUSD': holding['valueUSD'],
            'realisedUSD': realised,
            'unrealisedUSD': unrealised,
            'contributionUSD': None if unrealised is None else realised + unrealised,
            'sharePct': share,
            'shareBasis': basis,
            'large': share is not None and share >= 25,
            'priceDate': (holding.get('mark') or {}).get('date'),
            'priceNote': _note(holding),
        })
    rows.sort(key=lambda row: (-(row['sharePct'] or 0), row['symbol']))
    compare = comparison(ledger, marks, spy, account['asOf'])
    return {
        'openCostUSD': cost,
        'recordedValueUSD': account['totalValueUSD'],
        'cashUSD': account['cashUSD'],
        'realisedUSD': account['realisedUSD'],
        'unrealisedUSD': account['knownUnrealisedUSD'] if account['complete'] else None,
        'complete': account['complete'],
        'shareBasis': basis,
        'holdings': rows,
        'companies': _groups(rows, 'symbol'),
        'sectors': _groups(rows, 'sector'),
        'concentration': concentration_shock(account, rows, -10),
        'pnlStory': pnl_story(account, ledger, marks, compare),
        'closed': account.get('closedRealised') or [],
        'unpriced': account['unpriced'],
        'comparison': compare,
        'notice': 'Allocation uses current recorded value when every holding has a price from the last seven days. Otherwise the bars show share of open cost and are labelled as cost, not value. A holding of 25% or more is marked as a large exposure. The labelled −10% scenario uses only that largest marked holding; cash and missing marks stay as recorded. Sector names come from the saved company directory. A symbol that is not listed there stays “Sector not recorded”.',
    }
