import { beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest';

import { Morphism } from '#project/morphism';

import { Traversal } from './Traversal.js';

describe('Traversal', () => {
  const input = Symbol('input');
  const first = Symbol('first');
  const second = Symbol('second');
  const modified = Symbol('modified');
  const rebuilt = Symbol('rebuilt');
  const getAll = vi.fn((): readonly symbol[] => [first, second]);
  const rebuild = vi.fn(() => rebuilt);
  const fn = vi.fn(() => modified);
  const pair = Traversal.of<symbol, symbol>(
    Morphism.of(getAll),
    Morphism.of((morphism: Morphism<symbol, symbol>) =>
      Morphism.of(getAll)
        .andThen(Morphism.flatMap(morphism.andThen(Morphism.of(s => [s]))))
        .andThen(Morphism.of(rebuild))
    )
  );

  const each = <A>(): Traversal<readonly A[], A> =>
    Traversal.of<readonly A[], A>(
      Morphism.id(),
      Morphism.of((morphism: Morphism<A, A>) =>
        Morphism.of((values: readonly A[]) =>
          values.map(value => morphism.apply(value))
        )
      )
    );
  const increment = Morphism.of((value: number) => value + 1);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('of', () => {
    it('must not call either function', () => {
      const read = vi.fn((): readonly symbol[] => []);
      const modify = vi.fn(() => Morphism.id<symbol>());

      expect(
        Traversal.of(Morphism.of(read), Morphism.of(modify))
      ).toBeInstanceOf(Traversal);
      expect(read).not.toHaveBeenCalled();
      expect(modify).not.toHaveBeenCalled();
    });
  });

  describe('getAll', () => {
    it('must call the function with the argument and return its result as is', () => {
      const result = pair.getAll(input);

      expect(getAll).toHaveBeenCalledExactlyOnceWith(input);
      expect(result).toEqual([first, second]);
    });

    it('must read every focus in order', () => {
      expect(each<number>().getAll([1, 2, 3])).toEqual([1, 2, 3]);
    });

    it('must read no focus from an empty source', () => {
      expect(each<number>().getAll([])).toEqual([]);
    });

    it('must be invariant in its source and focus', () => {
      expectTypeOf<Traversal<symbol, symbol>>().not.toExtend<
        Traversal<unknown, symbol>
      >();
      expectTypeOf<Traversal<symbol, symbol>>().not.toExtend<
        Traversal<symbol, unknown>
      >();
    });
  });

  describe('set', () => {
    it('must modify the source with a morphism that always returns the value', () => {
      const result = pair.set(input, modified);

      expect(rebuild).toHaveBeenCalledExactlyOnceWith([modified, modified]);
      expect(result).toBe(rebuilt);
    });

    it('must set every focus to the value', () => {
      expect(each<number>().set([1, 2, 3], 0)).toEqual([0, 0, 0]);
    });

    it('must read the value it set at every focus', () => {
      const traversal = each<number>();

      expect(traversal.getAll(traversal.set([1, 2], 9))).toEqual([9, 9]);
    });

    it('must leave the source unchanged when setting each focus to itself', () => {
      const traversal = each<number>();

      expect(traversal.modify(Morphism.id()).apply([1, 2, 3])).toEqual([
        1, 2, 3,
      ]);
    });

    it('must keep only the last of two sets', () => {
      const traversal = each<number>();

      expect(traversal.set(traversal.set([1, 2], 8), 9)).toEqual([9, 9]);
    });
  });

  describe('modify', () => {
    it('must pass the morphism to the modifier and return its result as is', () => {
      const result = pair.modify(Morphism.of(fn)).apply(input);

      expect(fn).toHaveBeenNthCalledWith(1, first);
      expect(fn).toHaveBeenNthCalledWith(2, second);
      expect(rebuild).toHaveBeenCalledExactlyOnceWith([modified, modified]);
      expect(result).toBe(rebuilt);
    });

    it('must not read or call the morphism before its result is applied', () => {
      pair.modify(Morphism.of(fn));

      expect(getAll).not.toHaveBeenCalled();
      expect(fn).not.toHaveBeenCalled();
    });

    it('must update every focus', () => {
      expect(each<number>().modify(increment).apply([1, 2, 3])).toEqual([
        2, 3, 4,
      ]);
    });

    it('must return a morphism from the source to itself', () => {
      expectTypeOf(pair.modify(Morphism.of(fn))).toEqualTypeOf<
        Morphism<symbol, symbol>
      >();
    });
  });

  describe('andThen', () => {
    const nested = each<readonly number[]>().andThen(each<number>());

    it('must read the foci of the next traversal within every focus of this one', () => {
      expect(nested.getAll([[1, 2], [], [3]])).toEqual([1, 2, 3]);
    });

    it('must modify the foci of the next traversal within every focus of this one', () => {
      expect(nested.modify(increment).apply([[1, 2], [], [3]])).toEqual([
        [2, 3],
        [],
        [4],
      ]);
    });

    it('must set through the next traversal and then this', () => {
      expect(
        nested.set(
          [
            [1, 2],
            [3, 4],
          ],
          0
        )
      ).toEqual([
        [0, 0],
        [0, 0],
      ]);
    });

    it('must not call any function before the composition is applied', () => {
      pair.andThen(pair);

      expect(getAll).not.toHaveBeenCalled();
      expect(rebuild).not.toHaveBeenCalled();
    });

    it('must compose into a traversal from the source of this one to the focus of the next', () => {
      expectTypeOf(nested).toEqualTypeOf<
        Traversal<readonly (readonly number[])[], number>
      >();
    });

    describe('when the chain is long', () => {
      const depth = 100_000;

      it('must not overflow the stack when nested to the right', () => {
        const composed = Array.from({ length: depth }).reduceRight<
          Traversal<number, number>
        >(acc => Traversal.id<number>().andThen(acc), Traversal.id());

        expect(composed.getAll(1)).toEqual([1]);
        expect(composed.set(1, 2)).toBe(2);
        expect(composed.modify(increment).apply(1)).toBe(2);
      });

      it('must not overflow the stack when nested to the left', () => {
        const composed = Array.from({ length: depth }).reduce<
          Traversal<number, number>
        >(acc => acc.andThen(Traversal.id()), Traversal.id());

        expect(composed.getAll(1)).toEqual([1]);
        expect(composed.set(1, 2)).toBe(2);
        expect(composed.modify(increment).apply(1)).toBe(2);
      });
    });
  });

  describe('id', () => {
    it('must read the source as its only focus and set by replacing it', () => {
      const value = Symbol('value');

      expect(Traversal.id<symbol>().getAll(input)).toEqual([input]);
      expect(Traversal.id<symbol>().set(input, value)).toBe(value);
    });

    it('must be a left identity for andThen', () => {
      const result = Traversal.id<symbol>()
        .andThen(pair)
        .modify(Morphism.of(fn))
        .apply(input);

      expect(Traversal.id<symbol>().andThen(pair).getAll(input)).toEqual([
        first,
        second,
      ]);
      expect(rebuild).toHaveBeenCalledExactlyOnceWith([modified, modified]);
      expect(result).toBe(rebuilt);
    });

    it('must be a right identity for andThen', () => {
      const result = pair
        .andThen(Traversal.id())
        .modify(Morphism.of(fn))
        .apply(input);

      expect(pair.andThen(Traversal.id()).getAll(input)).toEqual([
        first,
        second,
      ]);
      expect(rebuild).toHaveBeenCalledExactlyOnceWith([modified, modified]);
      expect(result).toBe(rebuilt);
    });
  });
});
