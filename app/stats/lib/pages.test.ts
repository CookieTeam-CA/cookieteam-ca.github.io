import { expect, test } from "bun:test";
import { pageNumbers } from "./pages";

test("offers the first, last and neighbouring pages", () => {
  expect(pageNumbers(1, 1)).toEqual([1]);
  expect(pageNumbers(1, 409)).toEqual([1, 2, null, 409]);
  expect(pageNumbers(200, 409)).toEqual([1, null, 199, 200, 201, null, 409]);
  expect(pageNumbers(409, 409)).toEqual([1, null, 408, 409]);
});

test("fills a gap of a single page", () => {
  expect(pageNumbers(4, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
});
