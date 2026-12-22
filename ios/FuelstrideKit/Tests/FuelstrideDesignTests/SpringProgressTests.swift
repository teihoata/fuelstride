import Testing
@testable import FuelstrideDesign

@Suite struct SpringProgressTests {
    @Test func everyTokenStartsAtZeroAndSettlesAtOne() {
        for role in MotionRole.allCases {
            let token = role.token
            #expect(token.progress(at: 0) == 0)
            #expect(token.progress(at: -1) == 0)
            #expect(token.progress(at: 3) == 1)
            #expect(token.progress(at: 0.05) > 0)
            #expect(token.progress(at: 0.05) < 1)
        }
    }

    @Test func fasterSpringsMoveFasterAndBouncySettlesQuickly() {
        let bouncy = GeneratedTokens.Motion.spatialBouncy
        let fast = GeneratedTokens.Motion.spatialFast
        let spatial = GeneratedTokens.Motion.spatialDefault
        #expect(fast.progress(at: 0.05) > spatial.progress(at: 0.05))
        #expect(bouncy.progress(at: 0.05) > 0.25)
        #expect(bouncy.progress(at: 0.65) == 1)
    }

    @Test func valuesStayClampedToOne() {
        for role in MotionRole.allCases {
            for step in 0..<100 {
                let value = role.token.progress(at: Double(step) * 0.01)
                #expect(value >= 0 && value <= 1)
            }
        }
    }
}
