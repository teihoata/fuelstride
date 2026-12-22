import Testing
@testable import FuelstrideDesign

@Suite struct ScallopGeometryTests {
    @Test func buildsTwelveLobesOnTheUnitSquare() {
        let lobes = 12
        let depth = 0.12
        let points = ScallopGeometry.points(lobes: lobes, depth: depth, samplesPerLobe: 12)
        #expect(points.count == lobes * 12)
        #expect(points.allSatisfy { $0.unitX >= 0 && $0.unitX <= 1 && $0.unitY >= 0 && $0.unitY <= 1 })

        let radii = points.map { point in
            let dx = (point.unitX - 0.5) * 2
            let dy = (point.unitY - 0.5) * 2
            return (dx * dx + dy * dy).squareRoot()
        }
        let outer = radii.max() ?? 0
        let inner = radii.min() ?? 0
        #expect(abs(outer - 1) < 0.0001)
        #expect(abs(inner - (1 - depth)) < 0.0001)
    }

    @Test func firstPointIsTheTopAndTheOutlineIsSymmetric() {
        let points = ScallopGeometry.points(samplesPerLobe: 6)
        #expect(abs(points[0].unitX - 0.5) < 0.0001)
        #expect(points[0].unitY < 0.001)
        let samples = 6
        let lobes = 12
        #expect(points.count == lobes * samples)
        for index in 0..<samples {
            let dx = points[index].unitX - 0.5
            let dy = points[index].unitY - 0.5
            let opposite = points[index + lobes * samples / 2]
            #expect(abs(opposite.unitX - 0.5 + dx) < 0.0003)
            #expect(abs(opposite.unitY - 0.5 + dy) < 0.0003)
        }
    }

    @Test func radiusDipsByTheTokenDepth() {
        let outer = ScallopGeometry.radius(at: 0)
        let inner = ScallopGeometry.radius(at: Double.pi / Double(ScallopGeometry.defaultLobes))
        #expect(abs(outer - 1) < 0.0001)
        #expect(abs(inner - (1 - GeneratedTokens.Shape.scallop.depth)) < 0.0001)
    }
}
