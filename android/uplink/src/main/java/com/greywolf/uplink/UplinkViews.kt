package com.greywolf.uplink

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.content.res.ColorStateList
import android.provider.Settings
import android.view.View
import android.view.animation.LinearInterpolator
import android.view.animation.OvershootInterpolator
import kotlin.math.min
import kotlin.math.sin

/** The glass look, drawn in code (no blur: cheap on Android 11). */
object UplinkGlass {
    const val WHITE = 0xFFFFFFFF.toInt()
    const val SOFT = 0xC7FFFFFF.toInt()
    const val FAINT = 0x8CFFFFFF.toInt()

    fun dp(c: Context, v: Float) = v * c.resources.displayMetrics.density
    fun withAlpha(c: Int, a: Float) = (c and 0x00FFFFFF) or ((a.coerceIn(0f, 1f) * 255).toInt() shl 24)

    fun animationsOn(c: Context): Boolean = try {
        Settings.Global.getFloat(c.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) > 0f
    } catch (_: Exception) { true }

    /** Frosted card: translucent white gradient, hairline light rim, optional accent tint, soft ripple. */
    fun card(c: Context, radiusDp: Float = 26f, tint: Int? = null, ripple: Boolean = false): android.graphics.drawable.Drawable {
        val top = tint?.let { withAlpha(it, 0.16f) } ?: 0x30FFFFFF
        val bottom = tint?.let { withAlpha(it, 0.06f) } ?: 0x14FFFFFF
        val g = GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, intArrayOf(top, bottom)).apply {
            cornerRadius = dp(c, radiusDp)
            setStroke(dp(c, 1f).toInt().coerceAtLeast(1), tint?.let { withAlpha(it, 0.35f) } ?: 0x40FFFFFF)
        }
        return if (ripple) RippleDrawable(ColorStateList.valueOf(0x26FFFFFF), g, null) else g
    }

    /** The main gradient pill button. */
    fun pill(c: Context, accents: IntArray, enabled: Boolean): android.graphics.drawable.Drawable {
        val cols = if (enabled) accents.map { withAlpha(it, 0.92f) }.toIntArray() else intArrayOf(0x24FFFFFF, 0x18FFFFFF)
        val g = GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT, cols).apply {
            cornerRadius = dp(c, 24f)
            setStroke(dp(c, 1f).toInt().coerceAtLeast(1), if (enabled) 0x66FFFFFF else 0x30FFFFFF)
        }
        return RippleDrawable(ColorStateList.valueOf(0x40FFFFFF), g, null)
    }
}

/**
 * The Uplink glyph: a satellite dish on a little stand with three signal arcs coming off its feed, in the host's
 * accent gradient. [transmitting] makes the arcs pulse outward one after another (while checking, downloading or
 * verifying); [received] lights all three arcs and adds a little glow ring under the stand.
 */
class UplinkGlyphView(context: Context, private val accents: IntArray) : View(context) {
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG)
    private val line = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND }
    private val disc = Paint(Paint.ANTI_ALIAS_FLAG)
    private val path = Path()
    private val rect = RectF()
    private var phase = 0f
    private var anim: ValueAnimator? = null
    var circle = true
        set(v) { field = v; invalidate() }
    var received = false
        set(v) { if (field != v) { field = v; invalidate() } }
    var transmitting = false
        set(v) { if (field != v) { field = v; updateAnim() } }

    override fun onAttachedToWindow() { super.onAttachedToWindow(); updateAnim() }
    override fun onDetachedFromWindow() { anim?.cancel(); anim = null; super.onDetachedFromWindow() }

    private fun updateAnim() {
        if (transmitting && isAttachedToWindow && UplinkGlass.animationsOn(context)) {
            if (anim == null) anim = ValueAnimator.ofFloat(0f, 1f).apply {
                duration = 1500; repeatCount = ValueAnimator.INFINITE; interpolator = LinearInterpolator()
                addUpdateListener { phase = it.animatedValue as Float; invalidate() }
                start()
            }
        } else { anim?.cancel(); anim = null; phase = 0f; invalidate() }
    }

    override fun onDraw(canvas: Canvas) {
        val w = width.toFloat(); val h = height.toFloat(); val s = min(w, h)
        val cx = w / 2f; val cy = h / 2f
        if (circle) {
            disc.shader = LinearGradient(0f, 0f, w, h, UplinkGlass.withAlpha(accents[0], 0.30f),
                UplinkGlass.withAlpha(accents[accents.size - 1], 0.18f), Shader.TileMode.CLAMP)
            canvas.drawCircle(cx, cy, s / 2f, disc)
            line.shader = null; line.color = 0x40FFFFFF; line.strokeWidth = s * 0.02f
            canvas.drawCircle(cx, cy, s / 2f - line.strokeWidth, line)
        }
        val u = s * (if (circle) 0.62f else 0.9f)      // glyph box
        val g = UplinkGlyph.geometry(u)
        canvas.save()
        canvas.translate(cx, cy)
        val grad = LinearGradient(-u / 2, -u / 2, u / 2, u / 2, accents, null, Shader.TileMode.CLAMP)
        // stand and base (behind the dish)
        line.shader = null; line.color = 0xCCFFFFFF.toInt(); line.strokeWidth = u * 0.045f
        canvas.drawLine(g.bottomX, g.bottomY, g.standX, g.baseTop, line)
        rect.set(g.standX - g.baseHalf, g.baseTop, g.standX + g.baseHalf, g.baseTop + u * 0.06f)
        fill.shader = null; fill.color = 0xF2FFFFFF.toInt()
        canvas.drawRoundRect(rect, u * 0.03f, u * 0.03f, fill)
        // the dish: a bowl (lower half of an ellipse) tilted to face up-right, a white rim, the feed arm and feed
        canvas.save()
        canvas.translate(g.dishX, g.dishY)
        canvas.rotate(UplinkGlyph.TILT_DEG)
        path.reset()
        rect.set(-g.bowlHalf, -g.bowlDepth, g.bowlHalf, g.bowlDepth)
        path.arcTo(rect, 0f, 180f, false)
        path.close()
        fill.shader = grad; fill.alpha = 245
        canvas.drawPath(path, fill)
        rect.set(-g.bowlHalf, -g.rimHalf, g.bowlHalf, g.rimHalf)
        fill.shader = null; fill.color = 0xF2FFFFFF.toInt()
        canvas.drawOval(rect, fill)
        line.shader = grad; line.strokeWidth = u * 0.03f
        canvas.drawLine(0f, 0f, 0f, -g.feedLen, line)
        line.shader = null
        canvas.restore()
        fill.shader = null; fill.color = 0xFFFFFFFF.toInt()
        canvas.drawCircle(g.feedX, g.feedY, u * 0.04f, fill)
        // signal arcs off the feed, pointing where the dish looks (white like the rim and feed, so they read on the disc)
        line.shader = null; line.color = 0xFFFFFFFF.toInt(); line.strokeWidth = u * 0.05f
        for (i in 0 until 3) {
            val r = g.arcRadii[i]
            line.alpha = (255 * UplinkGlyph.arcAlpha(i, phase, transmitting, received)).toInt()
            rect.set(g.feedX - r, g.feedY - r, g.feedX + r, g.feedY + r)
            canvas.drawArc(rect, UplinkGlyph.ARC_START_DEG, UplinkGlyph.ARC_SWEEP_DEG, false, line)
        }
        line.alpha = 255
        if (received) {
            line.color = UplinkGlass.withAlpha(accents[0], 0.7f); line.strokeWidth = u * 0.03f
            rect.set(g.standX - u * 0.26f, g.baseTop + u * 0.075f, g.standX + u * 0.26f, g.baseTop + u * 0.135f)
            canvas.drawOval(rect, line)
        }
        canvas.restore()
    }
}

/** The glyph's geometry and arc timing, pure so it can be tested and redrawn by the preview script. */
object UplinkGlyph {
    /** The dish is tilted this far clockwise from facing straight up, so it looks up and to the right. */
    const val TILT_DEG = 35f
    /** The arcs are centred on the dish's axis (-90 + tilt degrees) and span 80 degrees. */
    const val ARC_SWEEP_DEG = 80f
    const val ARC_START_DEG = -90f + TILT_DEG - ARC_SWEEP_DEG / 2f

    class Geometry(
        val dishX: Float, val dishY: Float, val bowlHalf: Float, val bowlDepth: Float, val rimHalf: Float, val feedLen: Float,
        val feedX: Float, val feedY: Float, val bottomX: Float, val bottomY: Float,
        val standX: Float, val baseTop: Float, val baseHalf: Float, val arcRadii: FloatArray,
    )

    /** Everything relative to the glyph box's centre, for a box of side [u]. */
    fun geometry(u: Float): Geometry {
        val t = Math.toRadians(TILT_DEG.toDouble())
        val sin = kotlin.math.sin(t).toFloat(); val cos = kotlin.math.cos(t).toFloat()
        val dx = -0.10f * u; val dy = 0.08f * u
        val depth = 0.17f * u; val feed = 0.21f * u
        return Geometry(
            dishX = dx, dishY = dy, bowlHalf = 0.30f * u, bowlDepth = depth, rimHalf = 0.05f * u, feedLen = feed,
            feedX = dx + feed * sin, feedY = dy - feed * cos,
            bottomX = dx - depth * sin * 0.8f, bottomY = dy + depth * cos * 0.8f,
            standX = -0.12f * u, baseTop = 0.36f * u, baseHalf = 0.17f * u,
            arcRadii = floatArrayOf(0.12f * u, 0.21f * u, 0.30f * u),
        )
    }

    /**
     * Arc [i] (0 = innermost) opacity. Still: inner arcs brighter than outer ones (all bright once [received]).
     * Transmitting: a pulse runs outward once per cycle ([phase] 0..1), each arc flaring as it passes.
     */
    fun arcAlpha(i: Int, phase: Float, transmitting: Boolean, received: Boolean): Float {
        if (!transmitting) return if (received) 1f else floatArrayOf(0.95f, 0.75f, 0.55f)[i]
        var k = phase - i / 3f
        if (k < 0) k += 1f
        return 0.25f + 0.75f * (1f - k)
    }
}

/** Gradient progress bar; [fraction] < 0 = indeterminate (a moving shimmer). */
class UplinkProgressView(context: Context, private val accents: IntArray) : View(context) {
    private val track = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0x22FFFFFF }
    private val bar = Paint(Paint.ANTI_ALIAS_FLAG)
    private val r = RectF()
    private var shown = 0f
    private var shimmer = 0f
    private var anim: ValueAnimator? = null
    var fraction: Float = 0f
        set(v) {
            field = v
            if (v < 0) startShimmer() else { anim?.cancel(); anim = null; glideTo(v) }
        }

    private fun glideTo(v: Float) {
        if (!UplinkGlass.animationsOn(context) || !isAttachedToWindow) { shown = v; invalidate(); return }
        val from = shown
        ValueAnimator.ofFloat(from, v).apply {
            duration = 160; addUpdateListener { shown = it.animatedValue as Float; invalidate() }; start()
        }
    }

    private fun startShimmer() {
        if (anim != null) return
        if (!UplinkGlass.animationsOn(context)) { shimmer = 0.5f; invalidate(); return }
        anim = ValueAnimator.ofFloat(0f, 1f).apply {
            duration = 1100; repeatCount = ValueAnimator.INFINITE; interpolator = LinearInterpolator()
            addUpdateListener { shimmer = it.animatedValue as Float; invalidate() }; start()
        }
    }

    override fun onDetachedFromWindow() { anim?.cancel(); anim = null; super.onDetachedFromWindow() }

    override fun onDraw(canvas: Canvas) {
        val h = height.toFloat(); val w = width.toFloat(); val rad = h / 2
        r.set(0f, 0f, w, h); canvas.drawRoundRect(r, rad, rad, track)
        bar.shader = LinearGradient(0f, 0f, w, 0f, accents, null, Shader.TileMode.CLAMP)
        if (fraction < 0) {
            val seg = w * 0.32f; val x = -seg + (w + seg) * shimmer
            r.set(maxOf(0f, x), 0f, minOf(w, x + seg), h)
        } else r.set(0f, 0f, maxOf(h, w * shown), h)
        canvas.drawRoundRect(r, rad, rad, bar)
    }
}

/** A glass pill switch whose gradient sweeps in behind a springy thumb. */
class UplinkSwitch(context: Context, private val accents: IntArray) : View(context) {
    private val trackOff = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0x2EFFFFFF }
    private val rim = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; color = 0x50FFFFFF }
    private val on = Paint(Paint.ANTI_ALIAS_FLAG)
    private val thumb = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFFFFFFFF.toInt() }
    private val r = RectF()
    private var pos = 0f
    var onChange: ((Boolean) -> Unit)? = null
    var checked = false
        private set

    init { isClickable = true; isFocusable = true; setOnClickListener { set(!checked, true); onChange?.invoke(checked) } }

    fun set(v: Boolean, animate: Boolean) {
        checked = v
        contentDescription = if (v) "On" else "Off"
        val target = if (v) 1f else 0f
        if (!animate || !UplinkGlass.animationsOn(context)) { pos = target; invalidate(); return }
        ValueAnimator.ofFloat(pos, target).apply {
            duration = 280; interpolator = OvershootInterpolator(1.6f)
            addUpdateListener { pos = it.animatedValue as Float; invalidate() }; start()
        }
    }

    override fun onMeasure(w: Int, h: Int) = setMeasuredDimension(UplinkGlass.dp(context, 50f).toInt(), UplinkGlass.dp(context, 30f).toInt())

    override fun onDraw(canvas: Canvas) {
        val w = width.toFloat(); val h = height.toFloat(); val rad = h / 2
        r.set(1f, 1f, w - 1, h - 1)
        canvas.drawRoundRect(r, rad, rad, trackOff)
        on.shader = LinearGradient(0f, 0f, w, 0f, accents, null, Shader.TileMode.CLAMP)
        on.alpha = (pos.coerceIn(0f, 1f) * 255).toInt()
        canvas.drawRoundRect(r, rad, rad, on)
        rim.strokeWidth = UplinkGlass.dp(context, 1f)
        canvas.drawRoundRect(r, rad, rad, rim)
        val tr = rad - UplinkGlass.dp(context, 4f)
        val x = rad + (w - 2 * rad) * pos
        canvas.drawCircle(x, h / 2, tr * (1f + 0.08f * sin(pos * Math.PI).toFloat()), thumb)
    }
}
