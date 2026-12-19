import os, sys, json, pyarrow.fs as pfs, pyarrow.dataset as ds
os.environ.setdefault('AWS_CA_BUNDLE','/root/.ccr/ca-bundle.crt')
fs=pfs.S3FileSystem(anonymous=True, region='us-west-2', proxy_options=os.environ['HTTPS_PROXY'])
R='overturemaps-us-west-2/release/2026-12-16.0'
def load(theme, typ, cols, extra=None, bb=(49.2,39.9,50.7,40.8)):
    d=ds.dataset(f'{R}/theme={theme}/type={typ}', filesystem=fs, format='parquet')
    f=(ds.field('bbox','xmin')>bb[0])&(ds.field('bbox','xmax')<bb[2])&(ds.field('bbox','ymin')>bb[1])&(ds.field('bbox','ymax')<bb[3])
    if extra is not None: f=f&extra
    return d.to_table(columns=cols, filter=f)
