import { Morphism } from '#project/morphism';
import { compose, convert, kind, Optic } from '#project/optic';

export class Traversal<in out S, in out A> extends Optic<
  'traversal',
  S,
  A,
  never
> {
  readonly [kind] = 'traversal';

  readonly #getAll: Morphism<S, readonly A[]>;

  readonly #modify: Morphism<Morphism<A, A>, Morphism<S, S>>;

  private constructor(
    getAll: Morphism<S, readonly A[]>,
    modify: Morphism<Morphism<A, A>, Morphism<S, S>>
  ) {
    super();

    this.#getAll = getAll;
    this.#modify = modify;
  }

  static of<S, A>(
    getAll: Morphism<S, readonly A[]>,
    modify: Morphism<Morphism<A, A>, Morphism<S, S>>
  ): Traversal<S, A> {
    return new Traversal(getAll, modify);
  }

  static id<S>(): Traversal<S, S> {
    return new Traversal(
      Morphism.of((s: S): readonly S[] => [s]),
      Morphism.id()
    );
  }

  getAll(s: S): readonly A[] {
    return this.#getAll.apply(s);
  }

  set(s: S, a: A): S {
    return this.modify(Morphism.of(() => a)).apply(s);
  }

  modify(morphism: Morphism<A, A>): Morphism<S, S> {
    return this.#modify.apply(morphism);
  }

  [convert](): this {
    return this;
  }

  [compose]<B>(next: Traversal<A, B>): Traversal<S, B> {
    return new Traversal(
      this.#getAll.andThen(Morphism.flatMap(next.#getAll)),
      next.#modify.andThen(this.#modify)
    );
  }
}
