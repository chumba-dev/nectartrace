import { useEffect, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { batchesApi } from '../lib/api';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import QRScanner from '../components/QRScanner';

const explorerUrl = 'https://amoy.polygonscan.com';

const statusContent = {
  verified: {
    title: 'Record found and unchanged',
    description:
      'The batch was recorded on the blockchain, and its anchored details and offer commitment match the current database record.',
    theme: 'border-emerald-400/40 bg-emerald-950/50 text-emerald-100',
    icon: '✓',
  },
  not_found: {
    title: 'No on-chain record found',
    description:
      'Check the batch ID on the label. If it is correct, be careful: this code is not in the NectarTrace blockchain records.',
    theme: 'border-red-400/40 bg-red-950/50 text-red-100',
    icon: '!',
  },
  record_changed: {
    title: 'Details do not match the blockchain',
    description:
      'The database copy is missing or differs from the on-chain record. Do not rely on the batch details shown.',
    theme: 'border-red-400/40 bg-red-950/50 text-red-100',
    icon: '!',
  },
  cooperative_removed: {
    title: 'Record found, but cooperative access is inactive',
    description:
      'The database and blockchain records match, but the cooperative’s registered wallet does not currently have permission to record batches.',
    theme: 'border-amber-400/40 bg-amber-950/50 text-amber-100',
    icon: '!',
  },
};

function formatDate(value) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not recorded';
  return new Intl.DateTimeFormat('en-KE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

function formatTimestamp(value) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not recorded';
  return new Intl.DateTimeFormat('en-KE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Africa/Nairobi',
    timeZoneName: 'short',
  }).format(date);
}

function sameValue(left, right) {
  if (
    left === null ||
    left === undefined ||
    right === null ||
    right === undefined
  ) {
    return true;
  }
  return String(left).toLowerCase() === String(right).toLowerCase();
}

function DetailRow({
  label,
  chainValue,
  databaseValue,
  format = (value) => value,
  equals = sameValue,
}) {
  const differs = !equals(chainValue, databaseValue);

  return (
    <div className="flex flex-col gap-1 border-b border-dust/15 py-3 last:border-0 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
      <dt className="shrink-0 text-sm text-dust">{label}</dt>
      <dd className="min-w-0 text-left font-medium text-ivory sm:text-right">
        <span className="break-all">{format(chainValue)}</span>
        {differs && (
          <span className="mt-1 block break-all text-xs font-normal text-red-200">
            Database: {format(databaseValue)}
          </span>
        )}
      </dd>
    </div>
  );
}

function ProofCheck({ passed, children }) {
  return (
    <li className="flex items-start gap-3 py-2 text-sm text-ivory">
      <span
        aria-hidden="true"
        className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
          passed === true
            ? 'bg-emerald-900 text-emerald-100'
            : passed === false
              ? 'bg-red-900 text-red-100'
              : 'bg-stone text-dust'
        }`}
      >
        {passed === true ? '✓' : passed === false ? '×' : '–'}
      </span>
      <span>{children}</span>
    </li>
  );
}

function JourneyStep({ title, value }) {
  return (
    <li className="relative pb-5 pl-6 last:pb-0">
      <span
        aria-hidden="true"
        className="absolute -left-[7px] top-1 h-3 w-3 rounded-full border-2 border-stone bg-beeswax"
      />
      <p className="font-medium text-ivory">{title}</p>
      <p className="text-sm text-dust">{value || 'Not recorded'}</p>
    </li>
  );
}

function BatchForm({ batchInput, setBatchInput, isPending, onSubmit, onScan }) {
  return (
    <Card className="p-5 sm:p-7">
      <form onSubmit={onSubmit} className="space-y-5">
        <div>
          <label
            htmlFor="verify-batch-id"
            className="mb-2 block text-sm text-dust"
          >
            Batch ID
          </label>
          <input
            id="verify-batch-id"
            type="text"
            value={batchInput}
            onChange={(event) => setBatchInput(event.target.value)}
            placeholder="e.g., BAR-2026-001"
            className="w-full rounded-md border border-dust/25 bg-obsidian px-4 py-3 font-mono text-ivory placeholder:text-dust/60 focus:border-beeswax focus:outline-none"
            required
          />
        </div>
        <div className="border-t border-dust/15 pt-5">
          <p className="mb-3 text-sm text-dust">
            Or scan the QR code on the jar
          </p>
          <QRScanner onScan={onScan} />
        </div>
        <Button type="submit" size="lg" className="w-full" disabled={isPending}>
          {isPending ? 'Checking record…' : 'Verify batch'}
        </Button>
      </form>
    </Card>
  );
}

export default function Verify() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const urlBatchId = searchParams.get('batchId')?.trim() || '';
  const inputSource = `${location.key}:${urlBatchId}`;
  const [inputState, setInputState] = useState({
    source: inputSource,
    value: urlBatchId,
  });
  const batchInput =
    inputState.source === inputSource ? inputState.value : urlBatchId;
  const [copyFeedback, setCopyFeedback] = useState('');
  const autoVerifiedIds = useRef(new Set());
  const checkAnotherRef = useRef(null);

  function setBatchInput(value) {
    setInputState({ source: inputSource, value });
  }

  useEffect(() => {
    document.title = 'Verify — NectarTrace';
  }, []);

  const verifyMutation = useMutation({
    mutationFn: (id) => batchesApi.verify(id).then((response) => response.data),
  });
  const { mutate: verifyBatch } = verifyMutation;
  const reportMutation = useMutation({
    mutationFn: (id) => batchesApi.report(id).then((response) => response.data),
  });

  useEffect(() => {
    if (!urlBatchId || autoVerifiedIds.current.has(urlBatchId)) return;
    autoVerifiedIds.current.add(urlBatchId);
    verifyBatch(urlBatchId);
  }, [urlBatchId, verifyBatch]);

  const result = verifyMutation.data;
  const data = result?.data;
  const chain = data?.chain;
  const database = data?.database;
  const status = result?.status;
  const banner = statusContent[status];
  const hasResult = Boolean(result && banner);

  function submitBatch(event) {
    event.preventDefault();
    const normalizedBatchId = batchInput.trim();
    if (!normalizedBatchId) return;
    reportMutation.reset();
    verifyBatch(normalizedBatchId);
  }

  function verifyScannedBatch(scannedBatchId) {
    setBatchInput(scannedBatchId);
    reportMutation.reset();
    verifyBatch(scannedBatchId);
  }

  async function copyTransactionHash() {
    if (!data?.transactionHash) return;
    try {
      await navigator.clipboard.writeText(data.transactionHash);
      setCopyFeedback('Transaction hash copied.');
    } catch {
      setCopyFeedback(
        'Could not copy the transaction hash. Select and copy it instead.'
      );
    }
  }

  function reportJar() {
    if (data?.batchId) reportMutation.mutate(data.batchId);
  }

  const activeListingUrl = data?.listingId
    ? `/listings/${data.listingId}`
    : null;

  return (
    <main className="container-content py-10 md:py-16">
      <section className="mb-7 max-w-3xl">
        <p className="mb-3 font-mono text-sm uppercase tracking-widest text-dust">
          Batch verification
        </p>
        <h1 className="mb-3 text-display-md font-display text-ivory">
          Check the record behind your jar.
        </h1>
        <p className="text-base text-dust sm:text-lg">
          Enter a batch ID or scan the QR code on a jar to see its record,
          recorded on the blockchain.
        </p>
      </section>

      {verifyMutation.isPending && (
        <Card className="mb-6 border-beeswax/30 p-5 text-beeswax" role="status">
          Checking the blockchain and database record…
        </Card>
      )}

      {verifyMutation.error && (
        <Card className="mb-6 border-red-400/40 bg-red-950/40 p-5" role="alert">
          <h2 className="font-display text-xl text-red-100">
            Verification unavailable
          </h2>
          <p className="mt-2 text-sm text-red-100/90">
            {verifyMutation.error.message}
          </p>
        </Card>
      )}

      {hasResult && (
        <section>
          <div
            aria-live="polite"
            aria-atomic="true"
            className={`mb-5 flex gap-4 rounded-xl border p-5 sm:p-6 ${banner.theme}`}
          >
            <span
              aria-hidden="true"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/20 text-xl font-bold"
            >
              {banner.icon}
            </span>
            <div>
              <h2 className="font-display text-2xl leading-tight sm:text-3xl">
                {status === 'not_found' && data?.batchId
                  ? `No record found for ${data.batchId}`
                  : banner.title}
              </h2>
              <p className="mt-2 text-sm leading-relaxed opacity-90 sm:text-base">
                {banner.description}
              </p>
            </div>
          </div>

          {status === 'not_found' ? (
            <Card className="mb-5 p-5 sm:p-6">
              <h3 className="mb-3 font-display text-xl text-ivory">
                What to do
              </h3>
              <ol className="space-y-2 text-sm text-dust">
                <li>1. Re-check the batch ID or scan the QR code again.</li>
                <li>2. Do not buy or use the honey if the code still fails.</li>
                <li>3. Report the jar so it can be investigated.</li>
              </ol>
            </Card>
          ) : (
            <>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="min-w-0 space-y-4">
                  <Card className="p-5 sm:p-6">
                    <h3 className="mb-3 font-display text-xl text-ivory">
                      Batch details
                      {status === 'record_changed' && (
                        <span className="ml-2 align-middle text-xs font-body text-red-200">
                          on-chain values
                        </span>
                      )}
                    </h3>
                    <dl>
                      <DetailRow
                        label="Batch ID"
                        chainValue={chain?.batchId}
                        databaseValue={database?.batchId}
                        format={(value) => value || 'Not recorded'}
                      />
                      <DetailRow
                        label="Village"
                        chainValue={chain?.village}
                        databaseValue={database?.village}
                        format={(value) =>
                          value ? `${value}, Baringo` : 'Not recorded'
                        }
                      />
                      <DetailRow
                        label="Cooperative"
                        chainValue={chain?.cooperativeName}
                        databaseValue={database?.cooperativeName}
                        format={(value) => value || 'Not recorded'}
                      />
                      <DetailRow
                        label="Harvested"
                        chainValue={chain?.harvestDate}
                        databaseValue={database?.harvestDate}
                        format={formatDate}
                      />
                      <DetailRow
                        label="Moisture"
                        chainValue={chain?.moisturePercent}
                        databaseValue={database?.moisturePercent}
                        equals={(left, right) =>
                          left === null ||
                          left === undefined ||
                          right === null ||
                          right === undefined
                            ? true
                            : Math.round(Number(left) * 10) ===
                              Math.round(Number(right) * 10)
                        }
                        format={(value) =>
                          value == null ? 'Not recorded' : `${value}%`
                        }
                      />
                      <DetailRow
                        label="Batch weight"
                        chainValue={chain?.weightKg}
                        databaseValue={database?.weightKg}
                        equals={(left, right) =>
                          left === null ||
                          left === undefined ||
                          right === null ||
                          right === undefined
                            ? true
                            : Math.round(Number(left) * 1000) ===
                              Math.round(Number(right) * 1000)
                        }
                        format={(value) =>
                          value == null ? 'Not recorded' : `${value} kg`
                        }
                      />
                      <DetailRow
                        label="Offer commitment"
                        chainValue={chain?.lotIdsHash}
                        databaseValue={database?.lotIdsHash}
                        format={(value) => value || 'Not recorded'}
                      />
                      <DetailRow
                        label="Recomputed from current offers"
                        chainValue={chain?.lotIdsHash}
                        databaseValue={data?.recomputedLotIdsHash}
                        format={(value) => value || 'Not recorded'}
                      />
                    </dl>
                    {status === 'verified' && chain?.moisturePercent < 20 && (
                      <span className="mt-3 inline-flex rounded-full bg-emerald-900 px-3 py-1 text-xs font-semibold text-emerald-100">
                        Within 20% limit
                      </span>
                    )}
                    {data?.farmerCount != null && (
                      <p className="mt-4 border-t border-dust/15 pt-4 text-sm text-ivory">
                        Honey from <strong>{data.farmerCount} farmers</strong>{' '}
                        <span className="text-dust">(names kept private)</span>
                      </p>
                    )}
                  </Card>

                  <Card className="p-5 sm:p-6">
                    <h3 className="mb-5 font-display text-xl text-ivory">
                      Journey
                    </h3>
                    <ol className="ml-1 border-l-2 border-dust/25">
                      <JourneyStep
                        title="Harvested"
                        value={`${formatDate(data?.journey?.harvestedAt)}, ${chain?.village || 'Village unavailable'}`}
                      />
                      <JourneyStep
                        title="Weighed and moisture tested"
                        value={formatTimestamp(data?.journey?.weighedAt)}
                      />
                      <JourneyStep
                        title="Recorded on blockchain"
                        value={formatTimestamp(data?.journey?.recordedAt)}
                      />
                      <JourneyStep
                        title="Listed for sale"
                        value={formatTimestamp(data?.journey?.listedAt)}
                      />
                    </ol>
                  </Card>
                </div>

                <div className="min-w-0 space-y-4">
                  <Card className="p-5 sm:p-6">
                    <h3 className="mb-3 font-display text-xl text-ivory">
                      Proof
                    </h3>
                    <ul className="mb-4 border-b border-dust/15 pb-3">
                      <ProofCheck passed>
                        Batch record found on the Polygon network
                      </ProofCheck>
                      <ProofCheck passed={data?.cooperative?.hasRole}>
                        {data?.cooperative?.hasRole === true
                          ? 'The cooperative wallet currently has recording access'
                          : data?.cooperative?.hasRole === false
                            ? 'The cooperative wallet does not currently have recording access'
                            : 'Cooperative wallet access could not be checked'}
                      </ProofCheck>
                      <ProofCheck passed={data?.recordMatches}>
                        {data?.recordMatches
                          ? `Anchored fields match the database copy, checked ${formatTimestamp(data?.checkedAt)}`
                          : 'Database fields do not match the chain record'}
                      </ProofCheck>
                      <ProofCheck passed={data?.lotIdsHashMatches}>
                        {data?.lotIdsHashMatches
                          ? 'Current offer IDs recompute to the on-chain commitment'
                          : 'Current offer IDs do not match the on-chain commitment'}
                      </ProofCheck>
                    </ul>

                    <dl>
                      <div className="border-b border-dust/15 py-3">
                        <dt className="mb-1 text-sm text-dust">Transaction</dt>
                        <dd className="break-all font-mono text-xs text-ivory">
                          {data?.transactionHash || 'Unavailable'}
                          {data?.transactionHash && (
                            <button
                              type="button"
                              onClick={copyTransactionHash}
                              className="ml-2 text-beeswax underline underline-offset-2"
                            >
                              Copy
                            </button>
                          )}
                        </dd>
                        {data?.transactionHash && (
                          <a
                            href={`${explorerUrl}/tx/${data.transactionHash}`}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-2 inline-block text-sm text-beeswax underline underline-offset-2"
                          >
                            View transaction on Polygonscan
                          </a>
                        )}
                      </div>
                      <DetailRow
                        label="Recording wallet"
                        chainValue={chain?.verifiedBy}
                        format={(value) => value || 'Unavailable'}
                      />
                      <div className="border-b border-dust/15 py-3">
                        <dt className="mb-1 text-sm text-dust">
                          Cooperative wallet
                        </dt>
                        <dd className="break-all font-mono text-xs text-ivory">
                          {data?.cooperative?.walletAddress || 'Unavailable'}
                        </dd>
                      </div>
                      <div className="border-b border-dust/15 py-3">
                        <dt className="mb-1 text-sm text-dust">Contract</dt>
                        <dd className="break-all font-mono text-xs text-ivory">
                          {data?.contractAddress ? (
                            <a
                              href={`${explorerUrl}/address/${data.contractAddress}`}
                              target="_blank"
                              rel="noreferrer"
                              className="text-beeswax underline underline-offset-2"
                            >
                              {data.contractAddress}
                            </a>
                          ) : (
                            'Unavailable'
                          )}
                        </dd>
                      </div>
                      <DetailRow
                        label="Block"
                        chainValue={data?.blockNumber}
                        format={(value) => value ?? 'Unavailable'}
                      />
                    </dl>
                    {copyFeedback && (
                      <p className="mt-2 text-xs text-dust" role="status">
                        {copyFeedback}
                      </p>
                    )}
                  </Card>

                  <Card className="p-5 sm:p-6">
                    <h3 className="mb-2 font-display text-xl text-ivory">
                      Scan activity
                    </h3>
                    {data?.scanCount == null ? (
                      <p className="text-sm text-dust">
                        Scan activity is unavailable.
                      </p>
                    ) : (
                      <>
                        <p className="text-sm text-ivory">
                          This code has been scanned{' '}
                          <strong>
                            {data.scanCount}{' '}
                            {data.scanCount === 1 ? 'time' : 'times'}
                          </strong>
                          .
                          {data.firstScannedAt && (
                            <>
                              {' '}
                              First scan: {formatTimestamp(data.firstScannedAt)}
                              .
                            </>
                          )}
                        </p>
                        <p className="mt-2 text-xs text-dust">
                          A high number of scans can mean the code was copied
                          onto other jars. Scan activity does not prove that
                          this physical jar is genuine.
                        </p>
                      </>
                    )}
                  </Card>
                </div>
              </div>

              <Card className="mt-4 p-5 sm:p-6">
                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <h3 className="mb-2 text-sm font-bold text-ivory">
                      What this proves
                    </h3>
                    <ul className="list-disc space-y-1 pl-5 text-sm text-dust">
                      <li>
                        Whether the anchored batch fields and current offer-ID
                        commitment match the database copy.
                      </li>
                      <li>
                        Which wallet submitted the recording transaction and
                        when.
                      </li>
                    </ul>
                  </div>
                  <div>
                    <h3 className="mb-2 text-sm font-bold text-ivory">
                      What it does not prove
                    </h3>
                    <ul className="list-disc space-y-1 pl-5 text-sm text-dust">
                      <li>That every jar carrying this code is genuine.</li>
                      <li>
                        That the honey has no added sugar. Moisture is only one
                        measurement.
                      </li>
                    </ul>
                  </div>
                </div>
              </Card>
            </>
          )}

          <div className="my-5 flex flex-wrap gap-3">
            {activeListingUrl && status === 'verified' && (
              <Button to={activeListingUrl}>Buy honey from this batch</Button>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={reportJar}
              disabled={
                reportMutation.isPending ||
                reportMutation.isSuccess ||
                !data?.batchId
              }
            >
              {reportMutation.isSuccess
                ? 'Report received'
                : reportMutation.isPending
                  ? 'Reporting…'
                  : 'Report a suspicious jar'}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                if (!checkAnotherRef.current) return;
                checkAnotherRef.current.open = true;
                checkAnotherRef.current.scrollIntoView({
                  behavior: 'smooth',
                  block: 'center',
                });
              }}
            >
              Check another batch
            </Button>
          </div>
          {reportMutation.error && (
            <p className="mb-5 text-sm text-red-200" role="alert">
              {reportMutation.error.message}
            </p>
          )}
          {reportMutation.isSuccess && (
            <p className="mb-5 text-sm text-emerald-100" role="status">
              {reportMutation.data.message}
            </p>
          )}
        </section>
      )}

      {!hasResult && (
        <section className="max-w-2xl">
          <BatchForm
            batchInput={batchInput}
            setBatchInput={setBatchInput}
            isPending={verifyMutation.isPending}
            onSubmit={submitBatch}
            onScan={verifyScannedBatch}
          />
        </section>
      )}

      {hasResult && (
        <details
          id="check-another-batch"
          ref={checkAnotherRef}
          className="mb-12"
        >
          <summary className="cursor-pointer rounded-lg border border-dust/20 bg-stone px-5 py-4 font-medium text-ivory marker:text-beeswax">
            Check another batch
          </summary>
          <div className="mt-4 max-w-2xl">
            <BatchForm
              batchInput={batchInput}
              setBatchInput={setBatchInput}
              isPending={verifyMutation.isPending}
              onSubmit={submitBatch}
              onScan={verifyScannedBatch}
            />
          </div>
        </details>
      )}

      <p className="mt-10 text-sm text-dust">
        Need help?{' '}
        <Link to="/marketplace" className="text-beeswax underline">
          Visit the marketplace
        </Link>
        .
      </p>
    </main>
  );
}
