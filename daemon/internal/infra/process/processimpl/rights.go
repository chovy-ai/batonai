package processimpl

import (
	"errors"
	"fmt"
	"net"
	"os"
	"slices"
	"syscall"

	"golang.org/x/sys/unix"
)

// stdioFiles is the number of descriptors passed per execution: stdin, stdout and stderr.
const stdioFiles = 3

// socketPair returns the daemon's end as a connection and the supervisor's end as a file. Both
// are close-on-exec; the supervisor's end is inherited only through ProcAttr.Files.
func socketPair() (*net.UnixConn, *os.File, error) {
	fds, err := unix.Socketpair(unix.AF_UNIX, unix.SOCK_STREAM, 0)
	if err != nil {
		return nil, nil, fmt.Errorf("create rights socket pair: %w", err)
	}
	syscall.CloseOnExec(fds[0])
	syscall.CloseOnExec(fds[1])
	local := os.NewFile(uintptr(fds[0]), "process-rights")
	remote := os.NewFile(uintptr(fds[1]), "process-rights-peer")
	conn, err := rightsConn(local)
	if err != nil {
		return nil, nil, errors.Join(err, remote.Close())
	}
	return conn, remote, nil
}

// rightsConn wraps a socket descriptor and closes the original, because FileConn duplicates it.
func rightsConn(file *os.File) (*net.UnixConn, error) {
	generic, err := net.FileConn(file)
	closeErr := file.Close()
	if err != nil {
		return nil, fmt.Errorf("open rights socket: %w", errors.Join(err, closeErr))
	}
	conn, ok := generic.(*net.UnixConn)
	if !ok {
		return nil, errors.Join(errors.New("rights descriptor is not a unix socket"), generic.Close(), closeErr)
	}
	if closeErr != nil {
		return nil, fmt.Errorf("close duplicated rights descriptor: %w", errors.Join(closeErr, conn.Close()))
	}
	return conn, nil
}

// sendFiles transfers the descriptors, tagged with the execution ID so the supervisor can
// detect a misaligned stream. The caller keeps ownership of files and closes them afterwards.
func sendFiles(conn *net.UnixConn, id string, files []*os.File) error {
	fds := make([]int, len(files))
	for i, file := range files {
		fds[i] = int(file.Fd())
	}
	n, oobn, err := conn.WriteMsgUnix([]byte(id), unix.UnixRights(fds...), nil)
	if err != nil {
		return fmt.Errorf("send child descriptors: %w", err)
	}
	if n != len(id) || oobn == 0 {
		return errors.New("send child descriptors: short write")
	}
	return nil
}

// receiveFiles reads the descriptors sent for id. All received descriptors are closed on error.
func receiveFiles(conn *net.UnixConn, id string) ([]*os.File, error) {
	if conn == nil {
		return nil, errors.New("stdio is unavailable without a rights socket")
	}
	tag := make([]byte, len(id))
	oob := make([]byte, unix.CmsgSpace(stdioFiles*4))
	n, oobn, _, _, err := conn.ReadMsgUnix(tag, oob)
	if err != nil {
		return nil, fmt.Errorf("receive child descriptors: %w", err)
	}
	fds, parseErr := parseRights(oob[:oobn])
	files := make([]*os.File, len(fds))
	for i, fd := range fds {
		syscall.CloseOnExec(fd)
		files[i] = os.NewFile(uintptr(fd), "child-stdio")
	}
	switch {
	case parseErr != nil:
		return nil, errors.Join(parseErr, closeFiles(files))
	case n != len(id) || string(tag[:n]) != id:
		return nil, errors.Join(errors.New("child descriptors belong to another execution"), closeFiles(files))
	case len(files) != stdioFiles:
		return nil, errors.Join(fmt.Errorf("received %d child descriptors, want %d", len(files), stdioFiles), closeFiles(files))
	}
	return files, nil
}

func parseRights(oob []byte) ([]int, error) {
	messages, err := unix.ParseSocketControlMessage(oob)
	if err != nil {
		return nil, fmt.Errorf("parse descriptor message: %w", err)
	}
	var fds []int
	for i := range messages {
		rights, err := unix.ParseUnixRights(&messages[i])
		if err != nil {
			return fds, fmt.Errorf("parse descriptor rights: %w", err)
		}
		fds = append(fds, rights...)
	}
	return fds, nil
}

// stdioPipes returns the child's ends and the daemon's ends in stdin, stdout, stderr order.
func stdioPipes() (child, parent []*os.File, err error) {
	for range stdioFiles {
		read, write, pipeErr := os.Pipe()
		if pipeErr != nil {
			return nil, nil, errors.Join(fmt.Errorf("open child stdio pipe: %w", pipeErr), closeFiles(child), closeFiles(parent))
		}
		if len(child) == 0 {
			child, parent = append(child, read), append(parent, write)
		} else {
			child, parent = append(child, write), append(parent, read)
		}
	}
	return child, parent, nil
}

// closeFiles closes each distinct file once; the /dev/null stdio repeats one file three times.
func closeFiles(files []*os.File) error {
	var errs []error
	for i, file := range files {
		if file != nil && !slices.Contains(files[:i], file) {
			errs = append(errs, file.Close())
		}
	}
	return errors.Join(errs...)
}
