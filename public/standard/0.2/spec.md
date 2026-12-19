# Open Result tests 0.2

Public working draft · PubBug · 19 December 2026

A correct sum can hide an impossible input. If two counts each cover 20 rows, replacing 20 and 20 with 19 and 21 preserves the total. We made that edit to our own summary of a [publisher workbook](https://pubbug.org/standard/trial#BSN-P-36F657D3). The original sum still matched. This extension lets the reader go back to the individual cells.

## Try it

[Download the trial kit](https://pubbug.org/standard/trial/kit.zip) and work inside open-result/0.2. Use Node.js 22 or later. Workbook extraction uses Python 3.9 or later, with no external packages. The checker reads only the local files you provide. The sample records contain addresses for attribution and retrieval.

```sh
node --test conformance.mjs
node run.mjs papers/SOCIAL.json
node run.mjs papers/BSN-P-36F657D3.json workbook.xlsx
node trial.mjs /path/to/workbooks
```

SOCIAL uses the abstract of [Camerer et al.](https://pubmed.ncbi.nlm.nih.gov/31346273/). Dividing 13 by 21 gives 61.90476… percent. The reported 62% is compatible. Change recipe.reported to "61" in a copy and run again. A new receipt identifies the hypothetical test. Preserve the published version.

For the third command, save [Watson et al.’s published file](https://static-content.springer.com/esm/art%3A10.1038%2Fs41586-020-03045-2/MediaObjects/41586_2020_3045_MOESM6_ESM.xlsx) as workbook.xlsx without resaving it in Excel. The comparison covers Sheet1 rows 3 through 22 and seven specified pairs. A matching file yields 140 of 140, all exact. This says nothing about why the values agree.

The last command checks the full saved trial.json against the reference receipts. Put each workbook in the supplied directory under its case ID with the .xlsx suffix, for example BSN-P-36F657D3.xlsx. Find the links at test.record.sources[0].url in the 21 entries with kind xlsx. Publisher files are distributed separately. Without these files, expect 21 blocked checks. The remaining 24 entries include eight manual cases. Reproducing a manual status means the same limitation remains.

## Test format

One UTF-8 JSON object wraps a [0.1 record](https://pubbug.org/standard/0.1/spec.md). Keep the original result bytes for 0.1 reviews and revision history. The test has its own identity. The five required fields are format ("open-result-test/0.2"), record (the complete 0.1 object), claim (local calculation ID), source (direct source ID on that claim) and recipe (one operation below). No additional properties. A target with a built-in replay must use that replay separately. Send one test per calculation. Preserve manual claims, qualifications and failed tests.

A producer MUST identify the exact inputs, units, assumptions, acceptable discrepancy and reason for that choice. Label retrospective selections. Distinguish the paper's authors, people who selected a comparison and people who ran it. Never include a private input in a public record. A checker MUST reject invalid references or fields, must never execute supplied code, and must preserve the evidence level in any reported result.

The receipt names the record, local claim and SHA-256 of the entire test file, including its recipe and whitespace. The sample files use JSON.stringify with two spaces and one trailing newline. Hash the bytes you received. Record a changed test separately even if the answer is unchanged. Checkers validate the embedded record but cannot determine whether a sentence or a choice of columns faithfully expresses the authors’ intent. As in 0.1, producers must use unique JSON keys. JSON.parse cannot detect duplicates after parsing.

### Workbook comparisons

The columns recipe has operation "columns", sheet (exact name), start and end (inclusive one-based row numbers), pairs (distinct strings like "I/R"), scale, offset and limit (decimal strings, scientific notation allowed). The referenced source MUST supply sha256 for the XLSX bytes. Check that digest before extraction. No inferred sheets, realignment, interpolation, dropping blanks, cached formula values or conversion of labels to numbers.

For each row and pair, take the absolute value of right minus (left times scale plus offset). Compare it with the nonnegative inclusive limit in exact decimal arithmetic. Count exact zero separately. Return the total, number within the limit, exact count, per-pair counts and first difference if present. A match requires every comparison to be within the limit. A mismatch needs at least one difference and complete evidence. Missing or changed bytes, a missing cell, formula, nonnumeric cell, ambiguous sheet or unsupported file MUST block the check. A source receipt names the matched file digest. Treat a replacement file as a new version requiring review.

The reference reader accepts ordinary numeric XLSX cells, up to 100,000 comparisons and 64 MiB per XML part. The browser only opens the trial's pinned workbooks. Use a trusted extractor in other environments. Literal decimals have at most 96 characters and absolute exponents up to 320. A match at a declared limit can depend entirely on the choice of limit.

### Printed comparisons

The recipe has operation, reported (plain decimal string retaining trailing zeros) and unit (output unit). Operands come from the named source's series entries in order. Each label should identify the quantity and its unit. Only the numbers are checked. The verifier takes 0.1 numeric inputs as their shortest round-trip decimal strings. Preserve printed precision separately when required. Reported values are allowed half a unit in the last displayed place on each side, including ties. Compatibility means the intervals overlap, even at a boundary. This conservative policy does not infer a tie-breaking convention.

| Operation | Inputs in order | Constraint |
| --- | --- | --- |
| product | Two factors | Their product |
| ratio | Numerator, positive denominator | Their quotient |
| percent | Nonnegative count, positive total | 100 times count divided by total, unit %. Whole counts with count at most total |
| oddsRatio2x2 | Events and other outcomes for A, then for B | Unadjusted cross-product ratio AD/BC for whole counts with positive denominator, unit odds ratio |
| ciBound | Lower and upper printed endpoints | The estimate falls inside those limits under a bracketing assumption. Some interval methods do not satisfy it |
| accuracyRange | Sensitivity, specificity, shared input decimal places | Between the two rates on one binary confusion matrix. Include input rounding |
| f1Bound | Precision, recall, shared input decimal places | Between zero and the harmonic mean of the upper ends. Assumes the same runs, classes and weights |

Rate bounds take unit "fraction" or "%" and widen both inputs by half a unit in their last printed place, clipped to their scale. F1 uses concavity of the harmonic mean with common weights. The bound is necessary and may be loose. Other operations take the stated inputs as given. The unrounded value or range is compared before display. Report compatible or outside, always with evidence "transcription". The checker cannot determine whether the transcription, model, rounding assumption or population was right. A mismatch does not assign fault.

The single-test command exits 0 for match or compatible, 1 for mismatch or outside, and 2 for blocked or invalid input. A blocked test has no verified source. An invalid test gives an error. Neither supports a negative scientific conclusion. Tests only address their named calculation. Downstream interpretations, evidence quality and independence require separate assessment. Use 0.1 for its native calculations, manual records, reviews and revision history. The trial kit includes those original records when no 0.2 recipe was needed or available.

## How we tested the draft

We froze the list before running the comparisons. The sample came from [PubBug's published workbook and drawing selections](https://github.com/dnncha/pubbug/blob/00093587f06edff63e0e4a2c8a7abf35cc891829/data/trace-excerpts.json) and [20 archived transcriptions](https://github.com/dnncha/pubbug/blob/00093587f06edff63e0e4a2c8a7abf35cc891829/data/cases.json). It includes a historical conversion addressed in a [published correction](https://doi.org/10.1016/j.chemosphere.2024.143903). These are selected examples. We did not reassess every source passage or publish new cases.

For each distinct DOI, we asked whether the operation could run from the specified inputs without first calculating the answer or substituting a summary of the work. We used the original checker on the embedded 0.1 records. It ran two sums. A future general-purpose implementation might express other operations through multiple steps. This experiment measures the direct checks we supplied.

We reserved DOIs whose lowercase UTF-8 SHA-256 begins with 0, 1, 2 or 3, keeping the already worked Watson example in development. Case metadata and earlier PubBug results were available. This was an internal regression exercise. We froze the new checker and conversion rules before executing the reserved comparisons. The [full results](https://pubbug.org/standard/0.2/trial.json) contain the records, limits, original outcomes, new receipts and controls.

| Set | Papers | Direct checks in 0.1 | With the extension |
| --- | ---: | ---: | ---: |
| Development | 31 | 2 | 24 |
| Reserved | 11 | 0 | 10 |
| Total | 42 | 2 | 34 |

Across 21 freshly retrieved workbooks we checked the file fingerprints and independently compared 37,492 selected numeric cells with the archived values. All agreed. Shared columns account for repeated use of some cells in 19,639 comparisons. We preserved Bunsen’s previously selected pairs, coefficients and limits. Of the 21 workbooks, 10 met every comparison with zero tolerance. In 11, at least one comparison needed tolerance. This is a replay of chosen relationships. It cannot measure discovery performance, scientific validity or the prevalence of problems.

In each workbook, withholding the file and truncating it by one byte both blocked replay. In each of 30 pairs we compared the left column one row ahead, omitting the last row. No shifted pair matched across its full overlap. We also replaced the first right-hand value by 1e50 in memory after extraction. The comparator located all 30 changes. These are artificial perturbations. They cannot establish a false-positive rate.

Separately, we transcribed three percentages selected for expected agreement from [economics](https://pubmed.ncbi.nlm.nih.gov/26940865/), [social science](https://pubmed.ncbi.nlm.nih.gov/31346273/) and [Many Labs 2](https://journals.sagepub.com/doi/10.1177/2515245918810225). All three were compatible at printed precision. We did not evaluate the individual replication outcomes. Code is distributed under the included MIT license. Original publications and files retain their own terms.
