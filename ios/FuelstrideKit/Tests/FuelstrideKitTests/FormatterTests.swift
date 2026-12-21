import Foundation
import Testing
@testable import FuelstrideKit

@Suite struct FormatterTests {
    @Test func formatsLocalDatesAsDayMonthYear() throws {
        #expect(try Formatters.formatDate("2026-12-21") == "21/12/2026")
        #expect(try Formatters.formatDate("2027-04-18") == "18/04/2027")
        #expect(throws: FormattingError.invalidLocalDate("2026-13-01")) {
            _ = try Formatters.formatDate("2026-13-01")
        }
        #expect(throws: FormattingError.invalidLocalDate("2026-02-30")) {
            _ = try Formatters.formatDate("2026-02-30")
        }
        #expect(throws: FormattingError.invalidLocalDate("21/12/2026")) {
            _ = try Formatters.formatDate("21/12/2026")
        }
    }

    @Test func formatsTimestampsInPacificAuckland() throws {
        #expect(try Formatters.formatDateTime("2026-12-20T06:00:00Z") == "20/12/2026")
        #expect(try Formatters.formatDateTime("2026-12-20T12:00:00Z") == "21/12/2026")
        #expect(try Formatters.formatDateTime("2026-06-20T12:00:00Z") == "21/06/2026")
        let parsed = try #require(Formatters.parseISODateTime("2026-12-20T06:00:00Z"))
        #expect(Formatters.formatDate(parsed) == "20/12/2026")
        #expect(throws: FormattingError.invalidDateTime("not-a-date")) {
            _ = try Formatters.formatDateTime("not-a-date")
        }
    }

    @Test func formatsDurationsCompactly() throws {
        #expect(try Formatters.formatDuration(0) == "0s")
        #expect(try Formatters.formatDuration(45) == "45s")
        #expect(try Formatters.formatDuration(750) == "12m 30s")
        #expect(try Formatters.formatDuration(3900) == "1h 5m")
        #expect(try Formatters.formatDuration(7269) == "2h 1m 9s")
        #expect(try Formatters.formatDuration(3120) == "52m")
        #expect(throws: FormattingError.invalidDuration) {
            _ = try Formatters.formatDuration(-1)
        }
    }

    @Test func formatsDistanceInMetresAndKilometres() throws {
        #expect(try Formatters.formatDistance(0) == "0 m")
        #expect(try Formatters.formatDistance(850) == "850 m")
        #expect(try Formatters.formatDistance(10000) == "10.00 km")
        #expect(try Formatters.formatDistance(10000, unit: .miles) == "6.21 mi")
        #expect(throws: FormattingError.invalidDistance) {
            _ = try Formatters.formatDistance(-5)
        }
    }

    @Test func formatsEnergyInKilojoulesOrKilocalories() throws {
        #expect(try Formatters.formatEnergy(kilojoules: 11500, unit: .kJ) == "11,500 kJ")
        #expect(try Formatters.formatEnergy(kilojoules: 11500, unit: .kcal) == "2,749 kcal")
        #expect(try Formatters.formatEnergy(kilojoules: 418.4, unit: .kcal) == "100 kcal")
        #expect(throws: FormattingError.invalidEnergy) {
            _ = try Formatters.formatEnergy(kilojoules: .infinity)
        }
    }

    @Test func formatsMoneyInNewZealandDollars() {
        #expect(Formatters.formatMoney(cents: 0) == "$0.00")
        #expect(Formatters.formatMoney(cents: 450) == "$4.50")
        #expect(Formatters.formatMoney(cents: 18000) == "$180.00")
        #expect(Formatters.formatMoney(cents: 123456) == "$1,234.56")
    }
}
