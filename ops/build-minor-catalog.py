"""Rebuild the small-world ephemeris and main-belt catalogue. Requires Python 3 and NumPy."""
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen
import json

import numpy as np
from numpy.polynomial import chebyshev as cheb

ROOT = Path(__file__).resolve().parents[1]
BODIES = {'Ceres': '1;', 'Vesta': '4;', 'Eris': '136199;', 'Haumea': '136108;', 'Makemake': '136472;'}
SEGMENT_SAMPLES = 16
ORDER = 12


def get_json(base, params):
    with urlopen(base + '?' + urlencode(params), timeout=90) as response:
        return json.load(response)


def query_vectors(identifier, start, stop, step):
    settings = dict(COMMAND=identifier, OBJ_DATA='NO', MAKE_EPHEM='YES', EPHEM_TYPE='VECTORS',
                    CENTER='500@10', START_TIME=start, STOP_TIME=stop, STEP_SIZE=f'{step} d',
                    REF_SYSTEM='ICRF', REF_PLANE='ECLIPTIC', OUT_UNITS='AU-D', VEC_TABLE='2',
                    VEC_CORR='NONE', TIME_TYPE='UT', CSV_FORMAT='YES')
    result = get_json('https://ssd.jpl.nasa.gov/api/horizons.api',
                      {'format': 'json', **{key: "'" + value + "'" for key, value in settings.items()}})
    text = result['result']
    if '$$SOE' not in text or 'Ecliptic of J2000.0' not in text or 'Sun (10)' not in text:
        raise ValueError('Unexpected Horizons response for ' + identifier)
    rows = []
    for line in text.split('$$SOE')[1].split('$$EOE')[0].strip().splitlines():
        fields = line.split(',')
        rows.append([float(fields[0]), *map(float, fields[2:8])])
    return np.asarray(rows)


def fit_segment(samples):
    width = samples[-1, 0] - samples[0, 0]
    t = 2 * (samples[:, 0] - samples[0, 0]) / width - 1
    degree = min(ORDER, 2 * len(t) - 2)
    derivatives = np.stack([cheb.chebval(t, cheb.chebder(term)) for term in np.eye(degree + 1)], axis=1)
    basis = np.vstack((cheb.chebvander(t, degree), derivatives / 3))
    targets = np.vstack((samples[:, 1:4], samples[:, 4:7] * width / 6))
    axis_coefficients = np.linalg.lstsq(basis, targets, rcond=None)[0].T
    for axis, coefficients in enumerate(axis_coefficients):
        left = samples[0, 1 + axis] - cheb.chebval(-1, coefficients)
        right = samples[-1, 1 + axis] - cheb.chebval(1, coefficients)
        coefficients[0] += (left + right) / 2
        coefficients[1] += (right - left) / 2
    return np.round(axis_coefficients, 12).tolist()


def compact(obj):
    return json.dumps(obj, separators=(',', ':'))


def make_ephemerides():
    source = ['// Generated Chebyshev coefficients for JPL Horizons heliocentric ECLIPJ2000 vectors.\n',
              '// Each segment stores three coordinate polynomials in AU, ordered by degree.\n',
              'export const minorEphemerides = {\n']
    checks = {}
    for name, identifier in BODIES.items():
        samples = query_vectors(identifier, '1999-11-01', '2101-09-01', 16)
        source.append(f'    {name}: {{epoch:{samples[0,0]}, end:{samples[-1,0]}, step:256, segments:[\n')
        for start in range(0, len(samples) - 1, SEGMENT_SAMPLES):
            coeff = fit_segment(samples[start:start + SEGMENT_SAMPLES + 1])
            source.append('        ' + compact(coeff) + ',\n')
        source.append('    ]},\n')
        verification = query_vectors(identifier, '1999-12-03 17:35', '2101-03-01', 2173)
        checks[name] = np.round(verification[:, :4], 12).tolist()
    (ROOT / 'js/minor-ephemeris-data.js').write_text(''.join(source) + '};\n')
    rows = ['  "' + name + '":[\n' + ',\n'.join('    ' + compact(row) for row in vectors) + '\n  ]'
            for name, vectors in checks.items()]
    (ROOT / 'tests/minor-horizons.json').write_text('{\n' + ',\n'.join(rows) + '\n}\n')


def make_belt():
    params = {'sb-class': 'MBA', 'sb-ns': 'n', 'fields': 'spkid,pdes,a,e,i,om,w,ma,n,epoch,H',
              'limit': 1802, 'sort': 'spkid', 'full-prec': 'true'}
    response = get_json('https://ssd-api.jpl.nasa.gov/sbdb_query.api', params)
    data = [r for r in response['data'] if r[1] not in ('1', '4')]
    if len(data) != 1800:
        raise ValueError('Inspect the main-belt catalogue before publishing')
    from datetime import date
    header = f'// JPL Small-Body Database, {date.today()}. Number, a, e, i, node, perihelion, M, n, epoch JD (TDB), H.\n'
    rows = []
    for row in data:
        digits = (0, 7, 7, 5, 5, 5, 5, 10, 1, 2)
        values = [round(float(value), d) if d else int(value) for value, d in zip(row[1:], digits)]
        rows.append('    ' + compact(values) + ',\n')
    (ROOT / 'js/main-belt-data.js').write_text(header + 'export const beltElements = [\n' + ''.join(rows) + '];\n')


if __name__ == '__main__':
    make_ephemerides()
    make_belt()
