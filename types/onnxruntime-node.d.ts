declare module "onnxruntime-node" {
  export class Tensor {
    constructor(
      type: string,
      data: Float32Array | Float64Array | Int32Array | BigInt64Array,
      dims?: readonly number[],
    );
    readonly data: Float32Array | Float64Array | Int32Array | BigInt64Array;
    readonly dims: number[];
  }

  export class InferenceSession {
    static create(
      path: string,
      options?: Record<string, unknown>,
    ): Promise<InferenceSession>;
    readonly inputNames: string[];
    readonly outputNames: string[];
    run(feeds: Record<string, Tensor>): Promise<Record<string, Tensor>>;
  }
}
