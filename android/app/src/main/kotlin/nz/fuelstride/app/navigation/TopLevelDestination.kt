package nz.fuelstride.app.navigation

import androidx.annotation.StringRes
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.ShoppingCart
import androidx.compose.ui.graphics.vector.ImageVector
import nz.fuelstride.app.R

/**
 * The five tabs of the app shell, in display order.
 *
 * The icons are the scaffold's stand-ins; A01 brings the Material Symbols mapping.
 */
enum class TopLevelDestination(val route: String, @param:StringRes val labelRes: Int, val icon: ImageVector) {
    Today("today", R.string.tab_today, Icons.Filled.Home),
    Train("train", R.string.tab_train, Icons.Filled.PlayArrow),
    Fuel("fuel", R.string.tab_fuel, Icons.Filled.Favorite),
    Shop("shop", R.string.tab_shop, Icons.Filled.ShoppingCart),
    Coach("coach", R.string.tab_coach, Icons.Filled.Person)
}
