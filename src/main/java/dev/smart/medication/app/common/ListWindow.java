package dev.smart.medication.app.common;

import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/** Existing collection responses remain arrays, with a bounded limit/offset window. */
public record ListWindow(long offset, int size) implements Pageable {
    public ListWindow {
        if (size < 1 || size > 100 || offset < 0 || offset > 10000)
            throw new IllegalArgumentException("Invalid list window");
    }

    public static Pageable request() {
        if (!(RequestContextHolder.getRequestAttributes()
                instanceof ServletRequestAttributes attributes)) return new ListWindow(0, 50);
        var request = attributes.getRequest();
        String limit = request.getParameter("limit"), offset = request.getParameter("offset");
        return new ListWindow(
                offset == null ? 0 : Long.parseLong(offset),
                limit == null ? 50 : Integer.parseInt(limit));
    }

    public int getPageNumber() {
        return (int) (offset / size);
    }

    public int getPageSize() {
        return size;
    }

    public long getOffset() {
        return offset;
    }

    public Sort getSort() {
        return Sort.by("id");
    }

    public Pageable next() {
        return new ListWindow(Math.min(10000, offset + size), size);
    }

    public Pageable previousOrFirst() {
        return new ListWindow(Math.max(0, offset - size), size);
    }

    public Pageable first() {
        return new ListWindow(0, size);
    }

    public Pageable withPage(int page) {
        return new ListWindow((long) page * size, size);
    }

    public boolean hasPrevious() {
        return offset > 0;
    }
}
