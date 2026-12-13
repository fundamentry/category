import { expect } from 'vitest';

import {
  type Either,
  Failure,
  Left,
  type Result,
  Right,
  Success,
} from '@fundamentry/coproduct';

const isResult = (value: unknown): value is Result<unknown, unknown> =>
  value instanceof Success || value instanceof Failure;

const unwrap = (result: Result<unknown, unknown>): unknown =>
  result.ok() ? result.value() : result.error();

const isEither = (value: unknown): value is Either<unknown, unknown> =>
  value instanceof Left || value instanceof Right;

expect.addEqualityTesters([
  function results(left: unknown, right: unknown, testers) {
    if (!isResult(left) && !isResult(right)) return undefined;

    return (
      isResult(left) &&
      isResult(right) &&
      left.ok() === right.ok() &&
      this.equals(unwrap(left), unwrap(right), testers)
    );
  },
  function eithers(left: unknown, right: unknown, testers) {
    if (!isEither(left) && !isEither(right)) return undefined;

    return (
      isEither(left) &&
      isEither(right) &&
      left.isLeft() === right.isLeft() &&
      this.equals(left.merge(), right.merge(), testers)
    );
  },
]);
