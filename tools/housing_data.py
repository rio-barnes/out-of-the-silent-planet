"""Build Housing Compass with a last-known-good metro snapshot and Watchfloor rates."""
import csv, datetime, io, json, lzma, math, os, re
from pathlib import Path
from urllib.request import urlopen

CACHE = Path(__file__).with_name('housing.json.xz')
BASE = 'https://files.zillowstatic.com/research/public_csvs/'
HOME = 'zhvi/Metro_zhvi_uc_sfrcondo_tier_0.33_0.67_sm_sa_month.csv'
RENT = 'zori/Metro_zori_uc_sfrcondomfr_sm_month.csv'

def series(path, today):
    with urlopen(BASE + path, timeout=35) as response:
        reader = csv.DictReader(io.TextIOWrapper(response, encoding='utf-8-sig'))
        dates = sorted(k for k in reader.fieldnames if re.fullmatch(r'\d{4}-\d\d-\d\d', k) and k <= today)
        result = {}
        for row in reader:
            name = row['RegionName']
            if not name or any(c in name for c in '<>"'):
                raise ValueError('Invalid market label')
            values = [[k, round(float(row[k]), 2)] for k in dates if row[k]]
            if len(values) >= 24 and all(math.isfinite(v) and v > 0 for _, v in values):
                result[name] = values
        return result

def refresh(data, today):
    homes, rents = series(HOME, today), series(RENT, today)
    markets = [dict(name=n, home=h, rent=rents[n]) for n,h in homes.items() if n in rents]
    old = next(m for m in data['markets'] if m['name']=='United States')
    new = next(m for m in markets if m['name']=='United States')
    if len(markets) < len(data['markets'])*.95 or any(new[k][-1][0] < old[k][-1][0] for k in ('home','rent')):
        raise ValueError('Incomplete Zillow download')
    updated = dict(data, markets=markets, retrieved=today)
    tmp = CACHE.with_suffix('.tmp')
    tmp.write_bytes(lzma.compress(json.dumps(updated,separators=(',',':')).encode()))
    tmp.replace(CACHE)
    return updated

def publish(out):
    data = json.loads(lzma.decompress(CACHE.read_bytes()))
    today = datetime.date.today().isoformat()
    if os.getenv('GITHUB_ACTIONS') and data['retrieved'][:7] != today[:7]:
        try:
            data = refresh(data, today)
        except Exception as error:
            print(f'::warning::Zillow refresh failed, retaining {data["retrieved"]} snapshot ({error})')
    series_data = json.loads((out/'watchfloor/watchfloor.json').read_text())['series']
    rates = {r[0]:r for r in data['rates']}
    for day, rate in series_data['MORTGAGE30US']['observations']:
        if 0 < rate < 30:
            rates[day] = [day, rate, rates.get(day,[None]*3)[2]]
    data['rates'] = sorted(rates.values())
    date, mortgage, _ = data['rates'][-1]
    yields = dict(series_data['DGS10']['observations'])
    if date in yields:
        data['benchmark'] = [date, mortgage, yields[date]]
    (out/'housing/market-data.json').write_text(json.dumps(data,separators=(',',':'),allow_nan=False))
