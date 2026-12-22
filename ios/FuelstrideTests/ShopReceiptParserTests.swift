import Foundation
import FuelstrideKit
import Testing
@testable import Fuelstride

@Suite struct ShopReceiptParserTests {
    @Test func parsesObservationLinesFromSucceededJob() throws {
        let job = try decodeJob(result: """
        {
          "observations": [
            {
              "id": "obs-1",
              "name": "Rolled oats",
              "brand": "Harraways",
              "retailer": "new_world",
              "storeName": "New World Victoria Park",
              "packSize": 1000,
              "packUnit": "g",
              "priceCents": 549,
              "unitPriceBasis": "kg",
              "memberPriceCents": 499,
              "multiBuy": { "quantity": 2, "totalCents": 980 },
              "isSpecial": true,
              "origin": "receipt",
              "ignoredField": "kept out"
            },
            {
              "name": "Bananas",
              "retailer": "paknsave",
              "packSize": 1,
              "packUnit": "kg",
              "priceCents": 349
            }
          ]
        }
        """)
        let parsed = ShopReceiptParser.parse(job: job)
        #expect(parsed.status == .succeeded)
        #expect(parsed.lines.count == 2)
        let oats = try #require(parsed.lines.first)
        #expect(oats.id == "obs-1")
        #expect(oats.name == "Rolled oats")
        #expect(oats.brand == "Harraways")
        #expect(oats.retailer == .newWorld)
        #expect(oats.storeName == "New World Victoria Park")
        #expect(oats.packSize == 1000)
        #expect(oats.packUnit == "g")
        #expect(oats.priceCents == 549)
        #expect(oats.unitPriceCents == 549)
        #expect(oats.unitPriceBasis == .kg)
        #expect(oats.memberPriceCents == 499)
        #expect(oats.multiBuy == MultiBuy(quantity: 2, totalCents: 980))
        #expect(oats.isSpecial)
        let bananas = try #require(parsed.lines.last)
        #expect(bananas.id == "receipt-line-1")
        #expect(bananas.unitPriceCents == 349)
        #expect(bananas.unitPriceBasis == .kg)
        #expect(!bananas.isSpecial)
        #expect(bananas.isIncluded)
    }

    @Test func countOnlyAndInvalidLinesReturnNoLines() throws {
        let countOnly = try decodeJob(result: #"{ "observations": 1 }"#)
        #expect(ShopReceiptParser.parse(job: countOnly).lines.isEmpty)

        let invalid = try decodeJob(result: """
        {
          "observations": [
            { "priceCents": 100, "packSize": 1, "packUnit": "each" },
            { "name": "Milk", "priceCents": 0, "packSize": 1, "packUnit": "l" },
            { "name": "Bread", "priceCents": 300, "packSize": 1, "packUnit": "loaf" }
          ]
        }
        """)
        #expect(ShopReceiptParser.parse(job: invalid).lines.isEmpty)
    }

    @Test func failedJobCarriesMessageAndQueuedReturnsStatus() throws {
        let errorBody = """
        { "code": "upstream_error", "message": "The receipt could not be read" }
        """
        let failed = try decodeJob(status: "failed", result: nil, error: errorBody)
        let parsed = ShopReceiptParser.parse(job: failed)
        #expect(parsed.status == .failed)
        #expect(parsed.lines.isEmpty)
        #expect(parsed.errorMessage == "The receipt could not be read")
        #expect(parsed.errorCode == .upstreamError)

        let aiOff = try decodeJob(
            status: "failed",
            result: nil,
            error: """
            { "code": "feature_unavailable", "message": "Receipt reading is not available." }
            """
        )
        let unavailable = ShopReceiptParser.parse(job: aiOff)
        #expect(unavailable.errorCode == .featureUnavailable)

        let queued = try decodeJob(status: "queued", result: nil)
        let pending = ShopReceiptParser.parse(job: queued)
        #expect(pending.status == .queued)
        #expect(pending.lines.isEmpty)
    }

    @Test func failedJobWithoutErrorUsesDefaultMessage() throws {
        let failed = try decodeJob(status: "failed", result: nil)
        let parsed = ShopReceiptParser.parse(job: failed)
        #expect(parsed.errorMessage == "The receipt could not be read.")
    }

    @Test func imageMediaTypesAndPreparation() {
        let png = Data([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])
        let jpeg = Data([0xFF, 0xD8, 0xFF, 0xE0])
        var webp = Data("RIFF".utf8)
        webp.append(Data([0, 0, 0, 0]))
        webp.append(Data("WEBP".utf8))
        #expect(ShopReceiptImage.mediaType(for: png) == .png)
        #expect(ShopReceiptImage.mediaType(for: jpeg) == .jpeg)
        #expect(ShopReceiptImage.mediaType(for: webp) == .webp)
        #expect(ShopReceiptImage.mediaType(for: Data("hello".utf8)) == nil)
        #expect(ShopReceiptImage.prepare(Data()) == nil)
        #expect(ShopReceiptImage.prepare(Data("not a photo".utf8)) == nil)
        let prepared = ShopReceiptImage.prepare(png)
        #expect(prepared?.mediaType == .png)
        #expect(prepared?.data == png)
    }

    private func decodeJob(
        status: String = "succeeded",
        result: String?,
        error: String? = nil
    ) throws -> Job {
        var parts = [
            #""id": "01936c8e-1c2a-7000-8000-000000000030""#,
            #""kind": "receipt_reading""#,
            #""status": "\#(status)""#,
            #""createdAt": "2026-12-20T03:00:00Z""#
        ]
        if let result {
            parts.append(#""result": \#(result)"#)
        } else {
            parts.append(#""result": null"#)
        }
        if let error {
            parts.append(#""error": \#(error)"#)
        }
        let json = "{\(parts.joined(separator: ","))}"
        return try StrictJSONDecoder().decode(Job.self, from: Data(json.utf8))
    }
}
